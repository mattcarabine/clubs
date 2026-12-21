/**
 * What player summaries are written from (CLUBS-94): one Squad Member's
 * style over every recorded Match up to the end of a London week, once for
 * each Job they have done enough of, as the profile's Influence and "How
 * they play" show it.
 */
import { and, count, eq, max } from "drizzle-orm";

import type { Db } from "~/db/client";
import { appearances, matches } from "~/db/schema";
import {
  type CoachingWeek,
  coachingWeek,
  coachingWeekLastMoment,
  londonWeekStart,
} from "~/lib/coaching-week";
import type { Job } from "~/lib/domain";
import type { CalendarDate } from "~/lib/london-time";

import { toPositionGroup } from "./convert";
import {
  jobTotals,
  type PlayerEventProfile,
  playerEventProfile,
} from "./event-stats";
import { DEFAULT_STATS_FILTER } from "./filter";
import { inJob, jobCounts, jobOf, type WithJob } from "./jobs";
import { isCountedAppearanceSql, isOurAppearance, matchScope } from "./scope";
import { opponentEventAppearances, squadAppearances } from "./squad";
import { groupBy, type PlayerTotals, summariseAppearances } from "./summaries";

/** A Job needs this many Appearances before a summary says how they do it. */
export const MIN_SUMMARY_APPEARANCES = 5;

/** A Squad Member due summaries, and the week they are as of. */
export interface PlayerSummarySubject {
  playerId: string;
  /** The Monday of the London week of their latest Appearance. */
  weekStart: CalendarDate;
}

/** The subject of one Job's summary: "935000001/defensive-midfield". */
export function playerSummaryKey(playerId: string, job: Job): string {
  return `${playerId}/${job}`;
}

/**
 * Every Squad Member with `MIN_SUMMARY_APPEARANCES` in a Job up to the
 * end of `week`, in ID order, each as of the week they last played in: so new
 * summaries are due only after a week they played. One query, counted in SQL:
 * it runs on every Poll.
 */
export async function playerSummarySubjects(
  db: Db,
  week: CoachingWeek,
): Promise<PlayerSummarySubject[]> {
  const rows = await db
    .select({
      playerId: appearances.playerId,
      positionGroup: appearances.positionGroup,
      buildType: appearances.buildType,
      played: count(),
      lastPlayedAt: max(matches.playedAt),
    })
    .from(appearances)
    .innerJoin(matches, eq(matches.matchId, appearances.matchId))
    .where(
      and(
        isOurAppearance,
        isCountedAppearanceSql,
        matchScope(db, DEFAULT_STATS_FILTER, {
          playedBetween: {
            start: new Date(0),
            end: coachingWeekLastMoment(week),
          },
        }),
      ),
    )
    .groupBy(
      appearances.playerId,
      appearances.positionGroup,
      appearances.buildType,
    );
  return summarySubjects(
    rows.map(({ positionGroup, buildType, ...row }) => ({
      ...row,
      job: jobOf(toPositionGroup(positionGroup), buildType),
    })),
  );
}

/**
 * The Jobs with `MIN_SUMMARY_APPEARANCES` among one Squad Member's
 * Appearances, most done first.
 */
export function summaryJobs(own: readonly WithJob[]): Job[] {
  return jobCounts(own)
    .filter((c) => c.appearances >= MIN_SUMMARY_APPEARANCES)
    .map((c) => c.job);
}

/** Some of one Squad Member's Appearances in one Job (null for unclear); a Job may come in several. */
interface PlayedCount extends WithJob {
  playerId: string;
  played: number;
  lastPlayedAt: Date | null;
}

/** Pure; exported for unit tests. */
export function summarySubjects(
  counts: readonly PlayedCount[],
): PlayerSummarySubject[] {
  return [...groupBy(counts, (c) => c.playerId)]
    .filter(([, own]) =>
      [...groupBy(own, (c) => c.job)].some(
        ([job, rows]) =>
          job !== null &&
          rows.reduce((sum, c) => sum + c.played, 0) >= MIN_SUMMARY_APPEARANCES,
      ),
    )
    .map(([playerId, own]) => ({
      playerId,
      weekStart: londonWeekStart(
        new Date(Math.max(...own.map((c) => c.lastPlayedAt?.getTime() ?? 0))),
      ),
    }))
    .sort((a, b) => a.playerId.localeCompare(b.playerId));
}

/** How a Squad Member does one Job. */
export interface JobSummaryBrief {
  job: Job;
  /** Their totals there. */
  totals: PlayerTotals;
  /** Their Event Stats there, beside the Yardstick for that Job. */
  events: PlayerEventProfile;
}

export interface PlayerSummaryBrief {
  playerId: string;
  name: string;
  /** One per Job with enough Appearances, most done first. */
  jobs: JobSummaryBrief[];
}

/**
 * One Squad Member's brief as of the end of the week starting `weekStart`,
 * or null when no Job has Match Events to describe by then. Two queries.
 * `nameFor` shapes the name, e.g. for a prompt.
 */
export async function getPlayerSummaryBrief(
  db: Db,
  playerId: string,
  weekStart: CalendarDate,
  nameFor: (name: string) => string = (name) => name,
): Promise<PlayerSummaryBrief | null> {
  const scope = {
    playedBetween: {
      start: new Date(0),
      end: coachingWeekLastMoment(coachingWeek(weekStart)),
    },
  };
  const [team, opponents] = await Promise.all([
    squadAppearances(db, DEFAULT_STATS_FILTER, { ...scope, withEvents: true }),
    opponentEventAppearances(db, DEFAULT_STATS_FILTER, scope),
  ]);
  const own = team.filter((a) => a.playerId === playerId);
  const latest = own.at(-1);
  if (!latest) return null;
  const yardstick = jobTotals(opponents);
  const jobs = summaryJobs(own).flatMap((job) => {
    const there = inJob(own, job);
    const events = playerEventProfile(there, team, yardstick);
    return events ? [{ job, totals: summariseAppearances(there), events }] : [];
  });
  if (jobs.length === 0) return null;
  return { playerId, name: nameFor(latest.name), jobs };
}
