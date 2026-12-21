/** Squad Member queries: Appearances, leaderboards and the Squad Member record. */
import {
  and,
  asc,
  eq,
  getTableColumns,
  inArray,
  isNotNull,
  max,
  min,
  not,
  sql,
} from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";

import type { Db } from "~/db/client";
import { appearances, clubs, matches, players } from "~/db/schema";
import type { MatchEvents } from "~/ea/events";
import { JOBS, type Job, type MatchType, type Outcome } from "~/lib/domain";
import { displayName, isFormerSquadMember } from "~/roster";

import type { JobChoices } from "./choices";
import { toMatchType, toOutcome, toPositionGroup } from "./convert";
import { eventCount, totalOf } from "./event-sql";
import {
  type EventAppearance,
  type EventStatValues,
  eventStatsOf,
} from "./event-stats";
import type { StatsFilter } from "./filter";
import { inJob, type JobCount, jobCounts, jobOf } from "./jobs";
import { aboveTeam, type MatchRatings, matchRatings } from "./rating-context";
import {
  type FormIndicator,
  formIndicator,
  type RecentChange,
  recentChanges,
} from "./recent-change";
import {
  isCountedAppearanceSql,
  isOurAppearance,
  isPlayedAppearanceSql,
  isShownMatch,
  matchScope,
  type ScopeOptions,
} from "./scope";
import {
  type AppearanceStats,
  groupBy,
  type PlayerTotals,
  summariseAppearances,
} from "./summaries";

/** One Appearance for Our Club, with its Match's context. */
export interface SquadAppearance extends AppearanceStats {
  playerId: string;
  name: string;
  matchId: string;
  matchType: MatchType;
  playedAt: Date;
  opponentClubId: string;
  opponentName: string;
  /** What they did in this Match (`jobOf`), or null when EA leaves it unclear. */
  job: Job | null;
  goalsFor: number;
  goalsAgainst: number;
  outcome: Outcome;
  dnf: boolean;
  /**
   * Whether a teammate dropped out of the Match (CLUBS-103): EA kept nothing
   * of what they did, so the Appearances on record are not the whole team.
   * Anything set against the team's total, or about who played together,
   * leaves the Match out.
   */
  teammateDroppedOut: boolean;
  /**
   * The Appearance's Match Events, only with `withEvents`; null when EA sent
   * none. Work figures out from them in the loader: the map itself is too
   * big to send to the browser.
   */
  events?: MatchEvents | null;
}

export interface SquadAppearanceOptions extends ScopeOptions {
  /** Only this Squad Member's Appearances. */
  playerId?: string;
  /**
   * Read each Appearance's Match Events too, for Event Stats (CLUBS-85):
   * everyone's, or only these Squad Members' (the rest get null).
   */
  withEvents?: boolean | readonly string[];
}

/** Every Appearance column but the Match Events, which are read only on request. */
const { events: eventsColumn, ...appearanceColumns } =
  getTableColumns(appearances);

/**
 * Our Club's counted Appearances (`isCountedAppearance`) in the Matches a
 * filter selects, oldest first. The building block for anything per Squad
 * Member or per line-up.
 */
function eventsSelection(withEvents: boolean | readonly string[]) {
  if (withEvents === true) return eventsColumn;
  if (withEvents === false || withEvents.length === 0) return sql<null>`null`;
  return sql`case when ${inArray(appearances.playerId, [...withEvents])} then ${appearances.events} end`.mapWith(
    eventsColumn,
  );
}

/** Whether anyone else at the Appearance's club has a 0-minute Appearance in its Match. */
const dropped = alias(appearances, "dropped");
const teammateDroppedOut =
  sql<boolean>`exists (select 1 from ${appearances} as "dropped" where ${dropped.matchId} = ${appearances.matchId} and ${dropped.clubId} = ${appearances.clubId} and ${dropped.secondsPlayed} = 0)`.mapWith(
    Boolean,
  );

export async function squadAppearances(
  db: Db,
  filter: StatsFilter,
  { playerId, withEvents = false, ...scope }: SquadAppearanceOptions = {},
): Promise<SquadAppearance[]> {
  const rows = await db
    .select({
      appearance: appearanceColumns,
      events: eventsSelection(withEvents),
      teammateDroppedOut,
      personaName: players.personaName,
      match: matches,
      opponentName: clubs.name,
    })
    .from(appearances)
    .innerJoin(matches, eq(matches.matchId, appearances.matchId))
    .innerJoin(players, eq(players.playerId, appearances.playerId))
    .innerJoin(clubs, eq(clubs.clubId, matches.opponentClubId))
    .where(
      and(
        isOurAppearance,
        isCountedAppearanceSql,
        matchScope(db, filter, scope),
        playerId ? eq(appearances.playerId, playerId) : undefined,
      ),
    )
    .orderBy(asc(matches.playedAt), asc(appearances.playerId));

  return rows.map(
    ({
      appearance,
      events,
      teammateDroppedOut,
      personaName,
      match,
      opponentName,
    }) => {
      const {
        matchId,
        clubId: _,
        positionGroup: storedPosition,
        buildType,
        ...stats
      } = appearance;
      const positionGroup = toPositionGroup(storedPosition);
      return {
        ...stats,
        ...(withEvents ? { events } : {}),
        positionGroup,
        job: jobOf(positionGroup, buildType),
        name: displayName(appearance.playerId, personaName),
        matchId,
        matchType: toMatchType(match.matchType),
        playedAt: match.playedAt,
        opponentClubId: match.opponentClubId,
        opponentName: opponentName ?? match.opponentClubId,
        goalsFor: match.goalsFor,
        goalsAgainst: match.goalsAgainst,
        outcome: toOutcome(match.result),
        dnf: match.dnf,
        teammateDroppedOut,
      };
    },
  );
}

/**
 * The opposing humans' Appearances with Match Events in the Matches a filter
 * selects, for the Yardstick (`jobTotals`). Whoever played counts, on
 * either side of a rage quit: EA zeroes a quitter's named stats, never their
 * Match Events.
 */
export async function opponentEventAppearances(
  db: Db,
  filter: StatsFilter,
  scope: ScopeOptions = {},
): Promise<EventAppearance[]> {
  const rows = await db
    .select({
      positionGroup: appearances.positionGroup,
      buildType: appearances.buildType,
      secondsPlayed: appearances.secondsPlayed,
      redCards: appearances.redCards,
      events: appearances.events,
    })
    .from(appearances)
    .innerJoin(matches, eq(matches.matchId, appearances.matchId))
    .where(
      and(
        not(isOurAppearance),
        isPlayedAppearanceSql,
        isNotNull(appearances.events),
        matchScope(db, filter, scope),
      ),
    );
  return rows.map(({ positionGroup, buildType, ...row }) => ({
    ...row,
    job: jobOf(toPositionGroup(positionGroup), buildType),
  }));
}

/** Both clubs' choices in some Matches, before they are shared out (`choiceBreakdown`). */
export interface ClubChoiceCounts {
  /** One per Squad Member with Match Events in those Matches, by Job. */
  players: { playerId: string; name: string; jobs: JobChoices[] }[];
  /** The opposing humans' together, by Job. */
  opponents: JobChoices[];
}

/**
 * Each Squad Member's choices (CLUBS-100) and the opposing humans' in the
 * Matches a filter selects, per Job (CLUBS-107), summed in SQL so the Worker
 * never parses a Match Events map for them. Whoever played counts,
 * on either side of a rage quit: EA zeroes a quitter's named stats, never
 * their Match Events. An Appearance with no Match Events adds no choices.
 */
export async function clubChoiceCounts(
  db: Db,
  filter: StatsFilter,
  scope: ScopeOptions = {},
): Promise<ClubChoiceCounts> {
  // One group per Squad Member and one for every opposing human together, by
  // Position Group and Build Type: `jobOf` alone says which Job that is, so
  // a Job can come back as several rows, which `choiceBreakdown` adds up.
  const squadMember = sql<
    string | null
  >`case when ${isOurAppearance} then ${appearances.playerId} end`;
  const rows = await db
    .select({
      playerId: squadMember,
      positionGroup: appearances.positionGroup,
      buildType: appearances.buildType,
      personaName: max(players.personaName),
      bestChoices: totalOf(eventCount("bestOptionTaken")),
      goodChoices: totalOf(eventCount("goodOptionTaken")),
      noGoodOptions: totalOf(eventCount("noGoodOption")),
      poorChoices: totalOf(eventCount("shouldHavePassedElsewhere")),
    })
    .from(appearances)
    .innerJoin(matches, eq(matches.matchId, appearances.matchId))
    .leftJoin(players, eq(players.playerId, appearances.playerId))
    .where(and(isPlayedAppearanceSql, matchScope(db, filter, scope)))
    .groupBy(squadMember, appearances.positionGroup, appearances.buildType);
  const squad = new Map<string, ClubChoiceCounts["players"][number]>();
  const opponents: JobChoices[] = [];
  for (const row of rows) {
    const { playerId, personaName } = row;
    const choices: JobChoices = {
      job: jobOf(toPositionGroup(row.positionGroup), row.buildType),
      counts: {
        bestChoices: row.bestChoices,
        goodChoices: row.goodChoices,
        noGoodOptions: row.noGoodOptions,
        poorChoices: row.poorChoices,
      },
    };
    if (playerId === null) {
      opponents.push(choices);
      continue;
    }
    const member = squad.get(playerId) ?? {
      playerId,
      name: displayName(playerId, personaName),
      jobs: [],
    };
    member.jobs.push(choices);
    squad.set(playerId, member);
  }
  return { players: [...squad.values()], opponents };
}

export interface LeaderboardRow extends PlayerTotals {
  playerId: string;
  name: string;
  former: boolean;
  /** The biggest of the Squad Member's recent changes (CLUBS-37), or null. */
  recentChange: RecentChange | null;
  /** Hot or Cold form (CLUBS-40), or null for neither. */
  formIndicator: FormIndicator | null;
  /** Average rating minus their teammates' in the same Matches (CLUBS-66), or null with none rated. */
  aboveTeam: number | null;
  /** Their Event Stats (CLUBS-85), or null when no Appearance carried Match Events. */
  eventStats: EventStatValues | null;
}

/**
 * One row per Squad Member with totals over some Appearances (oldest first),
 * e.g. one Session's or one Job's, most Appearances first. `ratings` is
 * everyone's in the same Matches, for Above team: pass it when these are
 * only some of them.
 */
export function leaderboardRows(
  appearances: readonly SquadAppearance[],
  {
    includeFormer = false,
    ratings = matchRatings(appearances),
  }: {
    /** Include Former Squad Members (default: current squad only). */
    includeFormer?: boolean;
    ratings?: MatchRatings;
  } = {},
): LeaderboardRow[] {
  return [...groupBy(appearances, (a) => a.playerId).entries()]
    .map(([playerId, apps]) => {
      const name = apps[apps.length - 1].name;
      return {
        playerId,
        name,
        former: isFormerSquadMember(playerId),
        ...summariseAppearances(apps),
        recentChange: recentChanges(apps, name).biggest,
        formIndicator: formIndicator(apps),
        aboveTeam: aboveTeam(apps, ratings).gap,
        eventStats: eventStatsOf(apps),
      };
    })
    .filter((row) => includeFormer || !row.former)
    .sort(byAppearances);
}

/** `leaderboardRows` over the filtered Matches, e.g. those against one Opponent. One query. */
export async function squadLeaderboard(
  db: Db,
  filter: StatsFilter,
  { includeFormer, ...scope }: ScopeOptions & { includeFormer?: boolean } = {},
): Promise<LeaderboardRow[]> {
  return leaderboardRows(await squadAppearances(db, filter, scope), {
    includeFormer,
  });
}

/**
 * One Squad Member's line over every Job together: only what adds up
 * whatever they were doing. Anything that says how well they played is in
 * `SquadTables.jobs`, one Job at a time.
 */
export interface OverallRow {
  playerId: string;
  name: string;
  former: boolean;
  appearances: number;
  goals: number;
  assists: number;
  manOfTheMatch: number;
  /** The Jobs they did, most Appearances first. */
  jobs: JobCount[];
  /** Hot or Cold form (CLUBS-40), each Match against their usual in its Job; null for neither. */
  formIndicator: FormIndicator | null;
}

/** The Squad page: everyone's line, then a leaderboard for each Job. */
export interface SquadTables {
  overall: OverallRow[];
  /** The Jobs anyone listed did, in `JOBS` order. */
  jobs: { job: Job; rows: LeaderboardRow[] }[];
}

/** `SquadTables` over the filtered Matches, current squad only unless `includeFormer`. One query. */
export async function getSquadTables(
  db: Db,
  filter: StatsFilter,
  options: { includeFormer?: boolean } = {},
): Promise<SquadTables> {
  return squadTables(
    await squadAppearances(db, filter, { withEvents: true }),
    options,
  );
}

/** `getSquadTables` from Appearances already fetched (oldest first). Pure; exported for unit tests. */
export function squadTables(
  appearances: readonly SquadAppearance[],
  { includeFormer = false }: { includeFormer?: boolean } = {},
): SquadTables {
  const ratings = matchRatings(appearances);
  const overall = [...groupBy(appearances, (a) => a.playerId).entries()]
    .map(([playerId, apps]): OverallRow => {
      const totals = summariseAppearances(apps);
      return {
        playerId,
        name: apps[apps.length - 1].name,
        former: isFormerSquadMember(playerId),
        appearances: totals.appearances,
        goals: totals.goals,
        assists: totals.assists,
        manOfTheMatch: totals.manOfTheMatch,
        jobs: jobCounts(apps),
        formIndicator: formIndicator(apps),
      };
    })
    .filter((row) => includeFormer || !row.former)
    .sort(byAppearances);
  return {
    overall,
    jobs: JOBS.flatMap((job) => {
      const rows = leaderboardRows(inJob(appearances, job), {
        includeFormer,
        ratings,
      });
      return rows.length > 0 ? [{ job, rows }] : [];
    }),
  };
}

/** Most Appearances first, then by name. */
function byAppearances(
  a: { appearances: number; name: string },
  b: { appearances: number; name: string },
): number {
  return b.appearances - a.appearances || a.name.localeCompare(b.name);
}

/** A current Squad Member in Hot or Cold form. */
export interface SquadFormRow {
  playerId: string;
  name: string;
  formIndicator: FormIndicator;
}

/**
 * The current Squad Members in Hot or Cold form (CLUBS-40) among the overall
 * rows, biggest gap first, for the Squad page's Form watch strip.
 */
export function formWatch(rows: readonly OverallRow[]): SquadFormRow[] {
  const watch: SquadFormRow[] = [];
  for (const { playerId, name, former, formIndicator } of rows) {
    if (former || !formIndicator) continue;
    watch.push({ playerId, name, formIndicator });
  }
  return watch.sort(
    (a, b) => formGap(b.formIndicator) - formGap(a.formIndicator),
  );
}

function formGap({ recent, usual }: FormIndicator): number {
  return Math.abs(recent - usual);
}

export interface SquadMember {
  playerId: string;
  name: string;
  /** EA's latest persona name, which can differ from a Roster nickname. */
  personaName: string | null;
  former: boolean;
  /** When we first recorded an Appearance for Our Club: "Tracking since". */
  trackedSince: Date;
}

/** A Squad Member, or null when the ID has never appeared for Our Club in a shown Match. */
export async function getSquadMember(
  db: Db,
  playerId: string,
): Promise<SquadMember | null> {
  const [row] = await db
    .select({
      personaName: players.personaName,
      trackedSince: min(matches.playedAt),
    })
    .from(players)
    .innerJoin(appearances, eq(appearances.playerId, players.playerId))
    .innerJoin(matches, eq(matches.matchId, appearances.matchId))
    .where(and(eq(players.playerId, playerId), isOurAppearance, isShownMatch))
    .groupBy(players.playerId);
  if (!row?.trackedSince) return null;
  return {
    playerId,
    name: displayName(playerId, row.personaName),
    personaName: row.personaName,
    former: isFormerSquadMember(playerId),
    trackedSince: row.trackedSince,
  };
}

/** A Squad Member to pick from, e.g. in Compare's player switchers. */
export interface SquadMemberOption {
  playerId: string;
  name: string;
  former: boolean;
}

/**
 * Every Squad Member who has ever made an Appearance for Our Club, Former
 * ones included, by name. Not filtered: a picker offers the whole Squad.
 */
export async function listSquadMembers(db: Db): Promise<SquadMemberOption[]> {
  const rows = await db
    .selectDistinct({
      playerId: players.playerId,
      personaName: players.personaName,
    })
    .from(players)
    .innerJoin(appearances, eq(appearances.playerId, players.playerId))
    .innerJoin(matches, eq(matches.matchId, appearances.matchId))
    .where(and(isOurAppearance, isShownMatch));
  return rows
    .map(({ playerId, personaName }) => ({
      playerId,
      name: displayName(playerId, personaName),
      former: isFormerSquadMember(playerId),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
