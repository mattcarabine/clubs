/**
 * Comparison queries and roll-ups (CLUBS-20): two Squad Members side by side,
 * from our Recorded Appearances (which the `StatsFilter` narrows) or EA's
 * season totals (which it cannot). The URL format is in `comparison-params.ts`.
 */
import type { Db } from "~/db/client";
import type { Job } from "~/lib/domain";

import { type ChoiceMix, choiceMix } from "./choices";
import type { ComparisonParams, ComparisonScope } from "./comparison-params";
import { isCountedAppearance } from "./counted";
import { type EaSeasonTotals, eaMemberTotals } from "./ea-totals";
import {
  type EventStatValues,
  eventStatValues,
  eventTotals,
} from "./event-stats";
import type { StatsFilter } from "./filter";
import { chosenJob, inJob, jobCounts } from "./jobs";
import { type FormPoint, formSeries } from "./player";
import {
  type AboveTeam,
  aboveTeam,
  type Consistency,
  consistency,
  type MatchRatings,
  matchRatings,
  type RatingLink,
  ratingLink,
} from "./rating-context";
import { type FormIndicator, formIndicator } from "./recent-change";
import {
  listSquadMembers,
  type SquadAppearance,
  type SquadMemberOption,
  squadAppearances,
} from "./squad";
import {
  type PlayerTotals,
  type RecordSummary,
  summariseAppearances,
  summariseRecord,
} from "./summaries";

/** Below this many Matches, a figure carries a small-sample note. */
export const SMALL_SAMPLE = 3;

/** Whether a figure over `matches` Matches needs the small-sample note. */
export function isSmallSample(matches: number): boolean {
  return matches > 0 && matches < SMALL_SAMPLE;
}

/**
 * One side's input: a Squad Member's filtered Appearances, oldest first.
 */
export interface ComparisonSideInput {
  playerId: string;
  appearances: readonly SquadAppearance[];
}

/** One side of a Recorded Comparison. */
export interface ComparedTotals {
  totals: PlayerTotals;
  /** One point per counted Appearance, oldest first. */
  form: FormPoint[];
  /** Our Club's record in the Matches this side's Appearances count. */
  record: RecordSummary;
  /**
   * Hot or Cold form (CLUBS-40) over all this side's Appearances, whatever
   * the scope or the Job: form is the Squad Member's own.
   */
  formIndicator: FormIndicator | null;
  /** Rating against teammates in the same Matches (CLUBS-66), over this side's counted Appearances. */
  aboveTeam: AboveTeam;
  /** Floor and Spread over the same Appearances (CLUBS-74). */
  consistency: Consistency;
  /** Their Event Stats over the same Appearances (CLUBS-86); null without Match Events. */
  eventStats: EventStatValues | null;
  /** Their Choice Mix over the same Appearances (CLUBS-100); null with too few choices. */
  choices: ChoiceMix | null;
}

export interface ComparedSides {
  /** The Jobs that can be compared: with two sides, the ones both did (`comparableJobs`). */
  jobs: Job[];
  /** The Job both sides count (CLUBS-107); null when every one does. */
  job: Job | null;
  /** One per input, in order. */
  sides: ComparedTotals[];
  /** Under "Played together" with two sides: Our Club's record in the Shared Matches. */
  shared: RecordSummary | null;
  /**
   * With two sides: whether they rate well and badly in the same Matches
   * (CLUBS-66), over every Shared Match whatever the scope or Job.
   */
  link: RatingLink | null;
}

/** The Matches both Squad Members made an Appearance in, whatever their Jobs. */
export function sharedMatchIds(
  a: readonly SquadAppearance[],
  b: readonly SquadAppearance[],
): Set<string> {
  const inB = new Set(b.map((x) => x.matchId));
  return new Set(a.map((x) => x.matchId).filter((id) => inB.has(id)));
}

/**
 * The Jobs every side did, the ones the thinner side did most of first, so
 * the default rests on the most Matches both ways; one side's own, most
 * Appearances first. Empty when two never did the same Job.
 */
export function comparableJobs(inputs: readonly ComparisonSideInput[]): Job[] {
  const counts = inputs.map(
    ({ appearances }) =>
      new Map(jobCounts(appearances).map((c) => [c.job, c.appearances])),
  );
  const fewest = (job: Job) =>
    Math.min(...counts.map((side) => side.get(job) ?? 0));
  return [...(counts[0]?.keys() ?? [])]
    .filter((job) => fewest(job) > 0)
    .sort((a, b) => fewest(b) - fewest(a));
}

/**
 * Each side's totals under the scope, both in one Job: `picked` when they
 * both did it, or else the first of `comparableJobs`. "All jobs", or two who
 * never did the same one, counts every Appearance. "Played together" keeps
 * the Shared Matches among a side's own, whatever the other did in them; the
 * shared record covers every Shared Match.
 * `ratings` is every Squad Member's in the filtered Matches, for Above team
 * and the Rating link.
 */
export function compareSides(
  inputs: readonly ComparisonSideInput[],
  scope: ComparisonScope,
  ratings: MatchRatings,
  picked?: StatsFilter["job"],
): ComparedSides {
  const jobs = comparableJobs(inputs);
  const job = chosenJob(jobs, picked, { allowAll: true });
  const shared =
    scope === "together" && inputs.length === 2
      ? sharedMatchIds(inputs[0].appearances, inputs[1].appearances)
      : null;
  const inScope = (appearances: readonly SquadAppearance[]) =>
    shared ? appearances.filter((a) => shared.has(a.matchId)) : appearances;
  return {
    jobs,
    job,
    sides: inputs.map(({ appearances }) => {
      const selected = inScope(inJob(appearances, job));
      const counted = selected.filter(isCountedAppearance);
      const events = eventTotals(counted);
      return {
        totals: summariseAppearances(counted),
        form: formSeries(counted),
        record: summariseRecord(selected),
        formIndicator: formIndicator(appearances.filter(isCountedAppearance)),
        aboveTeam: aboveTeam(counted, ratings),
        consistency: consistency(counted),
        eventStats: events.appearances === 0 ? null : eventStatValues(events),
        choices: choiceMix(events.counts),
      };
    }),
    // A Squad Member appears once per Match, so A's Appearances are the Matches.
    shared: shared ? summariseRecord(inScope(inputs[0].appearances)) : null,
    link:
      inputs.length === 2
        ? ratingLink(inputs[0].playerId, inputs[1].playerId, ratings)
        : null,
  };
}

/**
 * The Squad Members to compare, A first: the IDs that belong to a Squad
 * Member, so an unknown ID leaves its side to the picker.
 */
export function resolveComparisonPlayers(
  ids: readonly string[],
  members: readonly SquadMemberOption[],
): SquadMemberOption[] {
  return ids.flatMap((id) => members.filter((m) => m.playerId === id));
}

interface ComparisonBase {
  /** The whole Squad, Former Squad Members included, for the player switchers. */
  members: SquadMemberOption[];
  /** The zero to two Squad Members compared, A first. */
  players: SquadMemberOption[];
}

export interface RecordedComparison extends ComparisonBase, ComparedSides {}

export interface EaComparison extends ComparisonBase {
  /** Each player's latest EA season totals, or null before their first Snapshot. */
  sides: (EaSeasonTotals | null)[];
}

/**
 * A Comparison from Recorded Appearances in the filtered Matches, in two
 * parallel queries: every Squad Member's Appearances are read, since Above team
 * and the Rating link need the whole line-up.
 */
export async function getComparison(
  db: Db,
  filter: StatsFilter,
  params: ComparisonParams,
): Promise<RecordedComparison> {
  const [members, appearances] = await Promise.all([
    listSquadMembers(db),
    params.players.length > 0
      ? squadAppearances(db, filter, {
          withEvents: params.players,
        })
      : [],
  ]);
  const players = resolveComparisonPlayers(params.players, members);
  const inputs = players.map(({ playerId }) => ({
    playerId,
    appearances: appearances.filter((a) => a.playerId === playerId),
  }));
  return {
    members,
    players,
    ...compareSides(
      inputs,
      params.scope,
      matchRatings(appearances),
      filter.job,
    ),
  };
}

/** A Comparison of EA's season totals, which the filter and Jobs cannot narrow. */
export async function getEaComparison(
  db: Db,
  params: ComparisonParams,
): Promise<EaComparison> {
  const [members, totals] = await Promise.all([
    listSquadMembers(db),
    eaMemberTotals(db, { includeFormer: true }),
  ]);
  const players = resolveComparisonPlayers(params.players, members);
  return {
    members,
    players,
    sides: players.map(
      (p) => totals.find((t) => t.playerId === p.playerId)?.season ?? null,
    ),
  };
}
