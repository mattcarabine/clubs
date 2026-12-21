/** Match queries: lists, counts, a single Match with both line-ups, and the club record. */
import { and, asc, count, desc, eq, inArray, min } from "drizzle-orm";

import type { Db } from "~/db/client";
import { appearances, clubs, matches, players } from "~/db/schema";
import { crestUrl } from "~/ea/crest";
import type { MatchKind, MatchResult } from "~/ea/parse";
import type { Job, MatchType, Outcome, PositionGroup } from "~/lib/domain";
import { type CalendarDate, londonDateKey } from "~/lib/london-time";
import { displayName } from "~/roster";

import { toMatchType, toOutcome, toPositionGroup } from "./convert";
import { type EventCounts, eventCounts } from "./event-stats";
import type { StatsFilter } from "./filter";
import { jobOf } from "./jobs";
import { isShownMatch, matchScope, type ScopeOptions } from "./scope";
import type { Kickoff } from "./sessions";
import {
  type AppearanceStats,
  groupBy,
  type RecordSummary,
  summariseRecord,
} from "./summaries";

export interface Club {
  clubId: string;
  /** EA's club name; falls back to the club ID when EA sent none. */
  name: string;
  /** The club's crest image on EA's CDN, or null when EA sent none. */
  crestUrl: string | null;
}

/**
 * Both clubs' Skill Ratings at a Match; null when it was never rated. `ours`
 * and `opponent` were read after the Match, so they include its result; the
 * gap before kick-off is `ratingGap` (`skill-rating.ts`).
 */
export interface MatchSkillRatings {
  ours: number | null;
  opponent: number | null;
  /** Our Skill Rating going into the Match; null with no reading then (CLUBS-88). */
  oursBefore: number | null;
}

/** One Match from Our Club's point of view. */
export interface MatchSummary {
  matchId: string;
  matchType: MatchType;
  playedAt: Date;
  opponent: Club;
  goalsFor: number;
  goalsAgainst: number;
  outcome: Outcome;
  /** Flag these in the UI: EA awarded the result because a side quit. */
  dnf: boolean;
  /**
   * The score EA awarded for a Rage Quit, ours first, where it differs from
   * the real score in `goalsFor` and `goalsAgainst` (CLUBS-87). Null
   * otherwise. Only the Match page mentions it.
   */
  awardedScore: readonly [number, number] | null;
  skillRatings: MatchSkillRatings;
}

export interface MatchListOptions extends ScopeOptions {
  /** Newest first (the default) or oldest first, e.g. for charts. */
  order?: "newest" | "oldest";
  limit?: number;
  offset?: number;
}

/** The columns `toSummary` reads, for queries joining `matches` to `clubs`. */
export const summaryColumns = {
  matchId: matches.matchId,
  matchType: matches.matchType,
  playedAt: matches.playedAt,
  opponentClubId: matches.opponentClubId,
  opponentName: clubs.name,
  opponentCrestAssetId: clubs.crestAssetId,
  goalsFor: matches.goalsFor,
  goalsAgainst: matches.goalsAgainst,
  result: matches.result,
  dnf: matches.dnf,
  awardedGoalsFor: matches.awardedGoalsFor,
  awardedGoalsAgainst: matches.awardedGoalsAgainst,
  ourSkillRating: matches.ourSkillRating,
  opponentSkillRating: matches.opponentSkillRating,
  ourRatingBefore: matches.ourRatingBefore,
};

/** Matches joined to their Opponent, selecting the columns `toSummary` reads. */
function selectSummaries(db: Db) {
  return db
    .select(summaryColumns)
    .from(matches)
    .innerJoin(clubs, eq(clubs.clubId, matches.opponentClubId));
}

/** The Matches a filter selects, newest first unless `order` says otherwise. */
export async function listMatches(
  db: Db,
  filter: StatsFilter,
  { order = "newest", limit, offset, ...scope }: MatchListOptions = {},
): Promise<MatchSummary[]> {
  let query = selectSummaries(db)
    .where(matchScope(db, filter, scope))
    // Match ID breaks ties so pages never shuffle or repeat across offsets.
    .orderBy(
      ...(order === "newest"
        ? [desc(matches.playedAt), desc(matches.matchId)]
        : [asc(matches.playedAt), asc(matches.matchId)]),
    )
    .$dynamic();
  if (limit !== undefined) query = query.limit(limit);
  if (offset !== undefined) query = query.offset(offset);
  return (await query).map(toSummary);
}

/** How many Matches a filter selects, for pagination. */
export async function countMatches(
  db: Db,
  filter: StatsFilter,
  scope: ScopeOptions = {},
): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(matches)
    .where(matchScope(db, filter, scope));
  return row?.total ?? 0;
}

/** The newest Match the filter selects, or null when there is none. */
export async function latestMatch(
  db: Db,
  filter: StatsFilter,
  scope: ScopeOptions = {},
): Promise<MatchSummary | null> {
  const [match] = await listMatches(db, filter, { ...scope, limit: 1 });
  return match ?? null;
}

/** The London date of the first recorded Match, or null before any. Ignores the filter. */
export async function firstMatchDate(db: Db): Promise<CalendarDate | null> {
  const [row] = await db
    .select({ playedAt: min(matches.playedAt) })
    .from(matches)
    .where(isShownMatch);
  return row?.playedAt ? londonDateKey(row.playedAt) : null;
}

/** Our Club's W/D/L, goals and points over the Matches a filter selects. */
export async function clubRecord(
  db: Db,
  filter: StatsFilter,
  scope: ScopeOptions = {},
): Promise<RecordSummary> {
  return summariseRecord(await listMatches(db, filter, scope));
}

/** Every shown Match's kick-off, oldest first, whatever the filter: Sessions span Match Types. */
export async function listKickoffs(db: Db): Promise<Kickoff[]> {
  return db
    .select({ matchId: matches.matchId, playedAt: matches.playedAt })
    .from(matches)
    .where(isShownMatch)
    .orderBy(asc(matches.playedAt), asc(matches.matchId));
}

/** One player's line in a Match, on either side. */
export interface MatchAppearance
  extends Omit<AppearanceStats, "positionGroup"> {
  playerId: string;
  /** Roster nickname for Squad Members, else EA's persona name. */
  name: string;
  clubId: string;
  isOurClub: boolean;
  positionGroup: PositionGroup | null;
  /** Null when what they did is unclear (`jobOf`). */
  job: Job | null;
  /**
   * What their Match Events count up to (CLUBS-86), only when asked for
   * (`getMatch`); null when EA sent none. The map itself never leaves here.
   */
  detail?: EventCounts | null;
}

export interface MatchDetail extends MatchSummary {
  /** Our Club's Appearances, then the Opponent's. */
  appearances: MatchAppearance[];
}

/** A Match with both clubs' Appearances, or null for an unknown ID or a Friendly. Ignores the filter. */
export async function getMatch(
  db: Db,
  matchId: string,
): Promise<MatchDetail | null> {
  const [match] = await getMatchDetails(db, [matchId], { detail: true });
  return match ?? null;
}

/**
 * Several Matches with both clubs' Appearances, oldest first, in two queries
 * whatever their number (at most 90, for D1's bound-parameter cap). Unknown
 * IDs and Friendlies are left out. Ignores the filter.
 */
export async function getMatchDetails(
  db: Db,
  matchIds: readonly string[],
  {
    detail = false,
  }: { /** Give each Appearance its `detail`. */ detail?: boolean } = {},
): Promise<MatchDetail[]> {
  if (matchIds.length === 0) return [];
  const [found, rows] = await Promise.all([
    selectSummaries(db)
      .where(and(inArray(matches.matchId, [...matchIds]), isShownMatch))
      .orderBy(asc(matches.playedAt), asc(matches.matchId)),
    db
      .select({ appearance: appearances, personaName: players.personaName })
      .from(appearances)
      .innerJoin(players, eq(players.playerId, appearances.playerId))
      .where(inArray(appearances.matchId, [...matchIds])),
  ]);
  const byMatch = groupBy(rows, (row) => row.appearance.matchId);

  return found.map((match) => {
    const lineups = (byMatch.get(match.matchId) ?? [])
      .map(({ appearance, personaName }): MatchAppearance => {
        // Match Events stay in the loader: the map is too big for the browser.
        const {
          matchId: _,
          events,
          positionGroup: storedPosition,
          buildType,
          ...stats
        } = appearance;
        const isOurClub = appearance.clubId !== match.opponentClubId;
        const positionGroup = toPositionGroup(storedPosition);
        return {
          ...stats,
          ...(detail && {
            detail: eventCounts({ redCards: stats.redCards, events }),
          }),
          positionGroup,
          job: jobOf(positionGroup, buildType),
          isOurClub,
          name: isOurClub
            ? displayName(appearance.playerId, personaName)
            : (personaName ?? appearance.playerId),
        };
      })
      .sort((a, b) => Number(b.isOurClub) - Number(a.isOurClub));

    return { ...toSummary(match), appearances: lineups };
  });
}

export interface SummaryRow {
  matchId: string;
  matchType: MatchKind;
  playedAt: Date;
  opponentClubId: string;
  opponentName: string | null;
  opponentCrestAssetId: string | null;
  goalsFor: number;
  goalsAgainst: number;
  result: MatchResult;
  dnf: boolean;
  awardedGoalsFor: number | null;
  awardedGoalsAgainst: number | null;
  ourSkillRating: number | null;
  opponentSkillRating: number | null;
  ourRatingBefore: number | null;
}

export function toSummary(row: SummaryRow): MatchSummary {
  return {
    matchId: row.matchId,
    matchType: toMatchType(row.matchType),
    playedAt: row.playedAt,
    opponent: {
      clubId: row.opponentClubId,
      name: row.opponentName ?? row.opponentClubId,
      crestUrl: crestUrl(row.opponentCrestAssetId),
    },
    goalsFor: row.goalsFor,
    goalsAgainst: row.goalsAgainst,
    outcome: toOutcome(row.result),
    dnf: row.dnf,
    awardedScore:
      row.awardedGoalsFor !== null && row.awardedGoalsAgainst !== null
        ? [row.awardedGoalsFor, row.awardedGoalsAgainst]
        : null,
    skillRatings: {
      ours: row.ourSkillRating,
      opponent: row.opponentSkillRating,
      oursBefore: row.ourRatingBefore,
    },
  };
}
