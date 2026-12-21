/** The Squad Member profile query (CLUBS-10): tracked form plus EA's own build, season and career totals. */
import type { Db } from "~/db/client";
import type { Job } from "~/lib/domain";

import {
  type EaCareerTotals,
  type EaSeasonTotals,
  eaCareerTotals,
  eaSeasonTotals,
} from "./ea-totals";
import {
  type EventStatId,
  type EventStatLine,
  eventStatLines,
  type JobTotals,
  jobTotals,
  type PlayerEventProfile,
  playerEventProfile,
} from "./event-stats";
import type { StatsFilter } from "./filter";
import { winPercentage } from "./formulas";
import { chosenJob, inJob, jobCounts } from "./jobs";
import {
  type PlayerOutcomeSplit,
  playerOutcomeSplit,
  playerRatingProfile,
  type Swing,
} from "./outcome-split";
import {
  type BuildChange,
  bestAppearances,
  buildHistory,
  type FormPoint,
  formSeries,
} from "./player";
import type { Consistency } from "./rating-context";
import {
  type FormIndicator,
  formIndicator,
  type RecentChanges,
  recentChanges,
} from "./recent-change";
import { memberSnapshots } from "./snapshots";
import {
  getSquadMember,
  opponentEventAppearances,
  type SquadAppearance,
  type SquadMember,
  squadAppearances,
} from "./squad";
import { type PlayerTotals, summariseAppearances } from "./summaries";

/** How a Squad Member does in one Job, for the side-by-side table. */
export interface JobProfile {
  job: Job;
  totals: PlayerTotals;
  /** Our Win % in those Matches, 0 to 100. */
  winPercentage: number | null;
  /** Their Event Stats there, each beside the opposing humans in the same Job; null with no Match Events. */
  lines: Record<EventStatId, EventStatLine> | null;
}

export interface PlayerProfile {
  member: SquadMember;
  /** Totals over every filtered Appearance, whatever the Job: the one line that adds them up. */
  overall: PlayerTotals;
  /** Each Job they did in the filtered Matches, most Appearances first. */
  jobs: JobProfile[];
  /**
   * The one Job everything below counts: the one picked, or the one they did
   * most. Null, counting every Appearance, only when none has a known Job.
   */
  countedJob: Job | null;
  /** Totals over the counted Appearances. */
  totals: PlayerTotals;
  /** One point per counted Appearance, oldest first. */
  form: FormPoint[];
  /** The 5 highest-rated counted Appearances, best first. */
  bestMatches: SquadAppearance[];
  /** Wins against Dropped Points over the counted Appearances. */
  outcomeSplit: PlayerOutcomeSplit;
  /** Our record when they rate above their own average against below it (CLUBS-70), same Appearances. */
  swing: Swing;
  /** Their Floor and Spread over the same Appearances (CLUBS-74). */
  consistency: Consistency;
  /**
   * Their Event Stats over the same Appearances (CLUBS-85): Influence, the
   * Yardstick, team shares and Result Movers. Null with no Match Events.
   */
  events: PlayerEventProfile | null;
  /** The last 10 counted Appearances against the ones before (CLUBS-37). */
  recentChanges: RecentChanges;
  /** Hot or Cold form (CLUBS-40) over every Appearance, each against their usual in its Job; null for neither. */
  formIndicator: FormIndicator | null;
  /** Build changes from `members/stats` Snapshots, oldest first; not filtered. */
  build: BuildChange[];
  /** The latest `members/career/stats` Snapshot, or null before the first; not filtered. */
  career: EaCareerTotals | null;
  /** The latest `members/stats` Snapshot (this Season), or null before the first; not filtered. */
  season: EaSeasonTotals | null;
}

/**
 * A Squad Member's profile, counting `filter.job` when they did it, or null
 * when the ID has never appeared for Our Club.
 */
export async function getPlayerProfile(
  db: Db,
  playerId: string,
  filter: StatsFilter,
): Promise<PlayerProfile | null> {
  const [member, team, opponents, seasonSnapshots, careerSnapshots] =
    await Promise.all([
      getSquadMember(db, playerId),
      // Every teammate's too: the team shares set theirs against the team's.
      squadAppearances(db, filter, { withEvents: true }),
      opponentEventAppearances(db, filter),
      memberSnapshots(db, playerId, "members/stats"),
      memberSnapshots(db, playerId, "members/career/stats"),
    ]);
  if (!member) return null;
  const own = team.filter((a) => a.playerId === playerId);
  const yardstick = jobTotals(opponents);
  const jobs = jobProfiles(own, yardstick);
  const countedJob = chosenJob(
    jobs.map(({ job }) => job),
    filter.job,
  );
  const ownSelected = inJob(own, countedJob);
  // Match Events never leave the loader: everything else reads plain rows.
  const selected = ownSelected.map(({ events: _, ...rest }) => rest);
  const latestCareer = careerSnapshots.at(-1);
  const latestSeason = seasonSnapshots.at(-1);
  return {
    member,
    overall: summariseAppearances(own),
    jobs,
    countedJob,
    totals: summariseAppearances(selected),
    form: formSeries(selected),
    bestMatches: bestAppearances(selected),
    outcomeSplit: playerOutcomeSplit(selected),
    ...playerRatingProfile(selected),
    events: playerEventProfile(ownSelected, team, yardstick),
    recentChanges: recentChanges(selected, member.name),
    formIndicator: formIndicator(own),
    build: buildHistory(seasonSnapshots),
    career: latestCareer ? eaCareerTotals(latestCareer) : null,
    season: latestSeason ? eaSeasonTotals(latestSeason) : null,
  };
}

/** Each Job a Squad Member did, most Appearances first. Pure; exported for unit tests. */
export function jobProfiles(
  own: readonly SquadAppearance[],
  yardstick: JobTotals,
): JobProfile[] {
  return jobCounts(own).map(({ job }) => {
    const there = inJob(own, job);
    return {
      job,
      totals: summariseAppearances(there),
      winPercentage: winPercentage(there.map((a) => a.outcome)),
      lines: eventStatLines(there, yardstick),
    };
  });
}
