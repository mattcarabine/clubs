/**
 * Analysis's comparison (CLUBS-60): reads the earlier side's Matches and
 * pairs them with the filter's own. One extra query, only while `?vs=` asks.
 */
import type { Db } from "~/db/client";
import { WEEKDAYS } from "~/lib/london-time";

import { dateRangeLabel, type StatsFilter } from "./filter";
import { listMatches, type MatchSummary } from "./matches";
import { splitByTimeOfDay, TIME_OF_DAY } from "./outcome-split";
import {
  type ComparedBucket,
  type ComparedFigure,
  compareFigures,
  earlierSide,
  pairBuckets,
} from "./period-compare";
import { summariseRecord } from "./summaries";
import { splitByWeekday } from "./trends";

export interface PeriodComparisonView {
  /** "Last 7 days". */
  currentLabel: string;
  /** "7 days before (14 Oct – 20 Oct)". */
  previousLabel: string;
  previousPlayed: number;
  figures: ComparedFigure[];
  byKickoff: ComparedBucket[];
  byDay: ComparedBucket[];
}

export interface PeriodComparison {
  /** Whether the filter has anything to compare with; false hides the control. */
  available: boolean;
  /** Null while no comparison is asked for, or none is available. */
  view: PeriodComparisonView | null;
}

/**
 * The comparison over `matches` (the filter's own, any order) when `wanted`,
 * or just whether there could be one.
 */
export async function getPeriodComparison(
  db: Db,
  filter: StatsFilter,
  matches: readonly MatchSummary[],
  wanted: boolean,
  now: Date,
): Promise<PeriodComparison> {
  const side = earlierSide(filter, now);
  if (!side || !wanted) return { available: side !== null, view: null };
  const earlier = await listMatches(db, side.filter);
  return {
    available: true,
    view: {
      currentLabel: dateRangeLabel(filter.dates, now),
      previousLabel: side.label,
      previousPlayed: earlier.length,
      figures: compareFigures(
        summariseRecord(matches),
        summariseRecord(earlier),
      ),
      byKickoff: pairBuckets(
        splitByTimeOfDay(matches),
        splitByTimeOfDay(earlier),
        TIME_OF_DAY.map((t) => t.label),
      ),
      byDay: pairBuckets(
        splitByWeekday(matches),
        splitByWeekday(earlier),
        WEEKDAYS,
      ),
    },
  };
}
