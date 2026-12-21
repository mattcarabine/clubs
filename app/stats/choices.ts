/**
 * The Choice Mix (CLUBS-100): EA's verdict on each pass and shot, as shares.
 *
 * After a player passes or shoots, EA shows one of four verdicts on screen
 * and counts each in the Match Events (ADR 0009): best option taken, good
 * option taken, no good option, should have passed elsewhere. As shares of
 * their total they show how well someone chooses, however much of the ball
 * they see.
 *
 * What the verdicts cover, checked on 90 production Matches (725 players'
 * Appearances, CLUBS-100): every pass and every shot gets one, near enough
 * (their total runs about 4% over, and the extra tracks the ball lost on
 * it); a shot on target earns "best option" far more often than a pass does
 * (about 0.45 a shot against 0.06 a completed pass); a pass that goes astray
 * is "no good option" about 6 times in 10 and "should have passed elsewhere"
 * the rest, almost never good or best. So this is how they choose, not how
 * well they strike a pass: pass completion says that.
 *
 * Read a ranking with care. Forwards get fewer good or best options than
 * midfielders (26% against 30%, ours and opponents' alike), so Analysis
 * ranks each Squad Member against the opposing humans doing the same Job
 * (CLUBS-101, CLUBS-107). And a Squad Member's share moved by up to 6 points between
 * two halves of 40 Matches each, as much as the gaps between them.
 *
 * Pure and client-safe.
 */
import { JOBS, type Job } from "~/lib/domain";

import type { EventCounts } from "./event-stats";

/** EA's four verdicts, best first: the order every bar and table uses. */
export const CHOICE_VERDICTS = [
  { id: "best", count: "bestChoices", label: "Best option" },
  { id: "good", count: "goodChoices", label: "Good option" },
  { id: "none", count: "noGoodOptions", label: "No good option" },
  {
    id: "poor",
    count: "poorChoices",
    label: "Should have passed elsewhere",
  },
] as const satisfies readonly {
  id: string;
  count: keyof EventCounts;
  label: string;
}[];

export type ChoiceVerdict = (typeof CHOICE_VERDICTS)[number]["id"];

/** The four counts a Choice Mix is worked out from. */
export type ChoiceCounts = Pick<
  EventCounts,
  (typeof CHOICE_VERDICTS)[number]["count"]
>;

/** Fewer choices than this (about one Match's worth) are not shared out at all. */
export const MIN_CHOICES = 20;

/**
 * Under this many choices (about fifteen Matches' worth) a share can be five
 * points or more out either way, as much as the gaps between Squad Members,
 * so the mix is marked "Small sample" and never ranked among the rest.
 */
export const SMALL_CHOICE_SAMPLE = 300;

export interface ChoiceMix {
  /** How many choices EA judged. */
  total: number;
  /** Each verdict's share, 0 to 100. */
  shares: Record<ChoiceVerdict, number>;
  /** Good and best options together, 0 to 100. */
  goodOrBest: number;
  /** Fewer than `SMALL_CHOICE_SAMPLE` choices. */
  smallSample: boolean;
}

/** How many choices some counts hold. */
export function choiceTotal(counts: ChoiceCounts): number {
  return CHOICE_VERDICTS.reduce(
    (sum, verdict) => sum + counts[verdict.count],
    0,
  );
}

/**
 * The Choice Mix of some counts; null under `MIN_CHOICES` choices. `judged`
 * is how many choices the counts really rest on, when they have been scaled
 * (a Yardstick's are, to the Squad Member's minutes): it is what the mix is
 * held to, and its `total`.
 */
export function choiceMix(
  counts: ChoiceCounts,
  judged = choiceTotal(counts),
): ChoiceMix | null {
  const sum = choiceTotal(counts);
  if (judged < MIN_CHOICES || sum <= 0) return null;
  const shares = Object.fromEntries(
    CHOICE_VERDICTS.map(({ id, count }) => [id, (counts[count] / sum) * 100]),
  ) as Record<ChoiceVerdict, number>;
  return {
    total: judged,
    shares,
    goodOrBest: shares.best + shares.good,
    smallSample: judged < SMALL_CHOICE_SAMPLE,
  };
}

/** Counts added together, e.g. every Squad Member's into Our Club's. */
export function sumChoiceCounts(rows: readonly ChoiceCounts[]): ChoiceCounts {
  const total: ChoiceCounts = {
    bestChoices: 0,
    goodChoices: 0,
    noGoodOptions: 0,
    poorChoices: 0,
  };
  for (const row of rows) {
    for (const { count } of CHOICE_VERDICTS) total[count] += row[count];
  }
  return total;
}

/** One side's choices in one Job. */
export interface JobChoices {
  /** Null for Appearances whose Job is unclear. */
  job: Job | null;
  counts: ChoiceCounts;
}

/**
 * Mixes in the order a page lists them (CLUBS-101): the furthest ahead of
 * their Yardstick first (`edge`), so a forward is not ranked below a
 * midfielder for playing up front; then those with no Yardstick, the most
 * good or best options first. The fewest "should have passed elsewhere"
 * breaks a tie, then the name. Small samples come after all the rest, in the
 * same order among themselves.
 */
export function rankChoices<
  T extends { name: string; mix: ChoiceMix; edge: number | null },
>(rows: readonly T[]): T[] {
  return [...rows].sort(
    (a, b) =>
      Number(a.mix.smallSample) - Number(b.mix.smallSample) ||
      Number(a.edge === null) - Number(b.edge === null) ||
      (b.edge ?? b.mix.goodOrBest) - (a.edge ?? a.mix.goodOrBest) ||
      a.mix.shares.poor - b.mix.shares.poor ||
      a.name.localeCompare(b.name),
  );
}

/** One Squad Member's line in one Job. */
export interface PlayerChoices {
  playerId: string;
  name: string;
  mix: ChoiceMix;
  /**
   * Their good or best share less the Yardstick's, in whole points between
   * the two shares as a page prints them, so the ranking never disagrees with
   * the figures beside it. Null with no Yardstick.
   */
  edge: number | null;
}

/** Everyone who did one Job, beside the opposing humans who did it. */
export interface JobChoiceBreakdown {
  job: Job;
  /**
   * The Yardstick's: the opposing humans in that Job. Null when they have too
   * few choices to be worth comparing with (a small sample).
   */
  yardstick: ChoiceMix | null;
  /** Ranked (`rankChoices`); a Squad Member under `MIN_CHOICES` there is left out. */
  players: PlayerChoices[];
}

/** Our Club's choices in some Matches: the team's, the opponents', and each Squad Member's. */
export interface ChoiceBreakdown {
  /** Every Squad Member's choices together, in every Job. */
  club: ChoiceMix;
  /** The opposing humans' in the same Matches; null when they have too few. */
  opponents: ChoiceMix | null;
  /** One per Job a Squad Member made enough choices in, in `JOBS` order. */
  jobs: JobChoiceBreakdown[];
}

/**
 * The breakdown from each side's counts per Job (a Job may come in several
 * rows). A Squad Member has a line in every Job they did, beside the opposing
 * humans in it. Null when Our Club has too few choices to share out, as
 * before Match Events were stored.
 */
export function choiceBreakdown(
  players: readonly {
    playerId: string;
    name: string;
    jobs: readonly JobChoices[];
  }[],
  opponents: readonly JobChoices[],
): ChoiceBreakdown | null {
  const mixOf = (rows: readonly JobChoices[]) =>
    choiceMix(sumChoiceCounts(rows.map((row) => row.counts)));
  const club = mixOf(players.flatMap((p) => p.jobs));
  if (!club) return null;
  return {
    club,
    opponents: mixOf(opponents),
    jobs: JOBS.flatMap((job) => {
      const mixIn = (rows: readonly JobChoices[]) =>
        mixOf(rows.filter((row) => row.job === job));
      const theirs = mixIn(opponents);
      const yardstick = theirs && !theirs.smallSample ? theirs : null;
      const inJob = players.flatMap(({ playerId, name, jobs }) => {
        const mix = mixIn(jobs);
        if (!mix) return [];
        const edge =
          yardstick &&
          Math.round(mix.goodOrBest) - Math.round(yardstick.goodOrBest);
        return [{ playerId, name, mix, edge }];
      });
      return inJob.length > 0
        ? [{ job, yardstick, players: rankChoices(inJob) }]
        : [];
    }),
  };
}

/** A Squad Member's Choice Mix on their profile, beside what it is set against. */
export interface PlayerChoiceProfile {
  own: ChoiceMix;
  /** The Yardstick's: the opposing humans doing the same Jobs. */
  yardstick: ChoiceMix | null;
  /** Our Club's in the Matches they played, theirs included. */
  team: ChoiceMix | null;
}

/**
 * `PlayerChoiceProfile` from each side's counts; null when the Squad Member
 * has too few. The Yardstick's counts are scaled to their minutes, so it
 * comes with how many choices the opposing humans really made (`judged`).
 */
export function playerChoiceProfile(
  own: ChoiceCounts,
  yardstick: { counts: ChoiceCounts; judged: number } | null,
  team: ChoiceCounts | null,
): PlayerChoiceProfile | null {
  const mix = choiceMix(own);
  if (!mix) return null;
  return {
    own: mix,
    yardstick: yardstick && choiceMix(yardstick.counts, yardstick.judged),
    team: team && choiceMix(team),
  };
}
