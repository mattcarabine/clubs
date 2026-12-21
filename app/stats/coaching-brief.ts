/**
 * Everything a Squad Member's weekly coaching notes are written from
 * (CLUBS-44): the week's Appearances, and their Recent changes, Hot or Cold
 * form, and stats and Outcome Split by Job as the week ended. Competitive Matches
 * only (the default filter), and nothing after the week, so a week's brief
 * never drifts.
 *
 * Whatever sets one thing against another (Recent changes, form, `detail`,
 * Wins against Dropped Points) stays within one Job (CLUBS-107), so a forward
 * who moves to midfield is not told their goals have dried up.
 */
import type { Db } from "~/db/client";
import { type CoachingWeek, coachingWeekLastMoment } from "~/lib/coaching-week";
import type { Job } from "~/lib/domain";

import {
  EVENT_STATS,
  type EventStatId,
  eventTotals,
  INFLUENCE,
} from "./event-stats";
import { DEFAULT_STATS_FILTER } from "./filter";
import { inJob, jobCounts } from "./jobs";
import { type PlayerOutcomeSplit, playerOutcomeSplit } from "./outcome-split";
import {
  type FormIndicator,
  formIndicator,
  hasFormBaseline,
  type RecentChanges,
  recentChanges,
} from "./recent-change";
import { type SquadAppearance, squadAppearances } from "./squad";
import { groupBy, type PlayerTotals, summariseAppearances } from "./summaries";

/** One Job a Squad Member did in the week, set against how they usually do it. */
export interface JobCoachingBrief {
  job: Job;
  /** The week's Appearances in it. */
  weekTotals: PlayerTotals;
  /** The last `RECENT_WINDOW` Appearances in it up to the week's end against the ones before. */
  recentChanges: RecentChanges;
  /**
   * The Event Stats behind Influence (CLUBS-94): the week's figure beside
   * the one over every Appearance up to its end, both in this Job. Null when
   * none of the week's Appearances in it has Match Events.
   */
  detail:
    | { id: EventStatId; week: number | null; usual: number | null }[]
    | null;
}

export interface PlayerCoachingBrief {
  playerId: string;
  name: string;
  /** The week's Appearances, oldest first. */
  week: SquadAppearance[];
  weekTotals: PlayerTotals;
  /** The Jobs they did in the week, most Appearances first. */
  jobsInWeek: JobCoachingBrief[];
  /** Over every Appearance up to the week's end, each against their usual in its Job. */
  formIndicator: FormIndicator | null;
  /** Whether they have done those Jobs long enough for form to mean anything. */
  formReady: boolean;
  /** Every Appearance up to the week's end, per Job, most Appearances first. */
  byJob: { job: Job; totals: PlayerTotals; outcomeSplit: PlayerOutcomeSplit }[];
  /** Every Appearance up to the week's end. */
  allTime: PlayerTotals;
}

/** The Event Stats a brief carries: what adds to a result, then what gives it away. */
const DETAIL_STATS: readonly EventStatId[] = [
  ...INFLUENCE.adds,
  ...INFLUENCE.costs,
];

function detailOf(
  inWeek: readonly SquadAppearance[],
  upToWeekEnd: readonly SquadAppearance[],
): JobCoachingBrief["detail"] {
  const week = eventTotals(inWeek);
  if (week.appearances === 0) return null;
  const usual = eventTotals(upToWeekEnd);
  return DETAIL_STATS.map((id) => ({
    id,
    week: EVENT_STATS[id].value(week),
    usual: EVENT_STATS[id].value(usual),
  }));
}

/**
 * The Squad Members with an Appearance in the week, in ID order: the
 * week's version, so a late Match bringing in someone new rewrites it. One
 * query over the week's Matches.
 */
export async function coachingPlayerIds(
  db: Db,
  week: CoachingWeek,
): Promise<string[]> {
  const apps = await squadAppearances(db, DEFAULT_STATS_FILTER, {
    playedBetween: { start: week.from, end: coachingWeekLastMoment(week) },
  });
  return [...new Set(apps.map((a) => a.playerId))].sort();
}

/**
 * A brief for each Squad Member who played in the week, by name. One query.
 * `nameFor` shapes the name the briefs' copy uses, e.g. for a prompt.
 */
export async function getCoachingBriefs(
  db: Db,
  week: CoachingWeek,
  nameFor: (name: string) => string = (name) => name,
): Promise<PlayerCoachingBrief[]> {
  const apps = await squadAppearances(db, DEFAULT_STATS_FILTER, {
    playedBetween: { start: new Date(0), end: coachingWeekLastMoment(week) },
    withEvents: true,
  });
  return coachingBriefs(apps, week, nameFor);
}

/**
 * The briefs from Our Club's Appearances up to the week's end (oldest
 * first): one per Squad Member with an Appearance in the week, by name.
 * Pure; exported for unit tests.
 */
export function coachingBriefs(
  appearances: readonly SquadAppearance[],
  week: CoachingWeek,
  nameFor: (name: string) => string = (name) => name,
): PlayerCoachingBrief[] {
  const briefs: PlayerCoachingBrief[] = [];
  for (const [playerId, all] of groupBy(appearances, (a) => a.playerId)) {
    const upToWeekEnd = all.filter((a) => a.playedAt < week.to);
    const inWeek = upToWeekEnd.filter((a) => a.playedAt >= week.from);
    if (inWeek.length === 0) continue;
    const name = nameFor(upToWeekEnd[upToWeekEnd.length - 1].name);
    briefs.push({
      playerId,
      name,
      week: inWeek,
      weekTotals: summariseAppearances(inWeek),
      jobsInWeek: jobCounts(inWeek).map(({ job }) => {
        const jobInWeek = inJob(inWeek, job);
        const jobUpToWeekEnd = inJob(upToWeekEnd, job);
        return {
          job,
          weekTotals: summariseAppearances(jobInWeek),
          recentChanges: recentChanges(jobUpToWeekEnd, name),
          detail: detailOf(jobInWeek, jobUpToWeekEnd),
        };
      }),
      formIndicator: formIndicator(upToWeekEnd),
      formReady: hasFormBaseline(upToWeekEnd),
      byJob: jobCounts(upToWeekEnd).map(({ job }) => {
        const did = inJob(upToWeekEnd, job);
        return {
          job,
          totals: summariseAppearances(did),
          outcomeSplit: playerOutcomeSplit(did),
        };
      }),
      allTime: summariseAppearances(upToWeekEnd),
    });
  }
  return briefs.sort((a, b) => a.name.localeCompare(b.name));
}
