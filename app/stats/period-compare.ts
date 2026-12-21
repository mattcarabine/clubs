/**
 * Analysis's "Compare to" (CLUBS-60, ADR 0008): the filtered Matches against
 * an earlier period. A date range compares with the same number of London
 * calendar days just before it. "All dates" has nothing before it, so it
 * never compares.
 *
 * Pure and client-safe: the loader picks the earlier filter here, runs it,
 * and pairs the two sides' figures and Win % buckets with the helpers below.
 */
import {
  addCalendarDays,
  type CalendarDate,
  calendarDaysBetween,
  formatCalendarRange,
  londonDateKey,
} from "~/lib/london-time";
import { formatCount } from "~/lib/number-format";

import {
  type CalendarRange,
  type DateRange,
  presetRange,
  type StatsFilter,
} from "./filter";
import { SMALL_SAMPLE_MATCHES } from "./outcome-split";
import type { ChangeDirection } from "./recent-change";
import type { RecordSummary } from "./summaries";
import type { SplitBucket } from "./trends";

/** `?vs=prev` compares a date range with the one before it. */
export const COMPARE_PARAM = "vs";
export const COMPARE_PREVIOUS = "prev";

/** Whether the URL asks for a comparison. Anything but `?vs=prev` does not. */
export function wantsComparison(params: URLSearchParams): boolean {
  return params.get(COMPARE_PARAM) === COMPARE_PREVIOUS;
}

/**
 * The N calendar days just before `range`, where N is its length: the last 7
 * days compare with the 7 before them, never with a year earlier.
 */
export function previousRange(range: CalendarRange): CalendarRange {
  const days = calendarDaysBetween(range.from, range.to) + 1;
  return {
    from: addCalendarDays(range.from, -days),
    to: addCalendarDays(range.from, -1),
  };
}

/** The calendar days a filter's date range covers, or null for "All dates". */
function calendarRangeOf(
  dates: DateRange,
  today: CalendarDate,
): CalendarRange | null {
  switch (dates.kind) {
    case "all":
      return null;
    case "preset":
      return presetRange(dates.preset, today);
    case "custom":
      return { from: dates.from, to: dates.to };
  }
}

/** The earlier side of a comparison: its filter and how to name it. */
export interface CompareSide {
  filter: StatsFilter;
  /** "7 days before (14 Oct – 20 Oct)". */
  label: string;
}

/**
 * What `filter` compares with: the same Matches over the days just before its
 * date range. Null for "All dates", which has nothing before it.
 */
export function earlierSide(
  filter: StatsFilter,
  now: Date,
): CompareSide | null {
  const current = calendarRangeOf(filter.dates, londonDateKey(now));
  if (!current) return null;
  const { from, to } = previousRange(current);
  const days = calendarDaysBetween(from, to) + 1;
  return {
    filter: { ...filter, dates: { kind: "custom", from, to } },
    label: `${formatCount(days, "day", "days")} before (${formatCalendarRange(from, to, now)})`,
  };
}

/** One headline figure for both sides. */
export interface ComparedFigure {
  id: "win" | "for" | "against" | "dropped";
  label: string;
  current: number | null;
  previous: number | null;
  /** current minus previous; null when either side has no value. */
  change: number | null;
  /** Up or down; null for no change or no value. */
  direction: ChangeDirection | null;
  /** Whether the change is good for us. */
  good: boolean | null;
  /** "Win %" in points, the rest per Match. */
  unit: "pts" | "per Match";
}

function perMatch(total: number, played: number): number | null {
  return played === 0 ? null : total / played;
}

function percentage(count: number, played: number): number | null {
  return played === 0 ? null : (count / played) * 100;
}

/** Win %, goals for and against per Match, and the share of Dropped Points, for both sides. */
export function compareFigures(
  current: RecordSummary,
  previous: RecordSummary,
): ComparedFigure[] {
  const figure = (
    id: ComparedFigure["id"],
    label: string,
    unit: ComparedFigure["unit"],
    higherIsBetter: boolean,
    value: (r: RecordSummary) => number | null,
  ): ComparedFigure => {
    const now = value(current);
    const before = value(previous);
    const change = now === null || before === null ? null : now - before;
    const direction =
      change === null || change === 0 ? null : change > 0 ? "up" : "down";
    return {
      id,
      label,
      current: now,
      previous: before,
      change,
      direction,
      good: direction === null ? null : (direction === "up") === higherIsBetter,
      unit,
    };
  };
  return [
    figure("win", "Win %", "pts", true, (r) => percentage(r.wins, r.played)),
    figure("for", "Goals scored", "per Match", true, (r) =>
      perMatch(r.goalsFor, r.played),
    ),
    figure("against", "Goals conceded", "per Match", false, (r) =>
      perMatch(r.goalsAgainst, r.played),
    ),
    figure("dropped", "Draws and defeats", "pts", false, (r) =>
      percentage(r.draws + r.losses, r.played),
    ),
  ];
}

/** One bucket (a day, a kick-off time) with both sides' Win %. */
export interface ComparedBucket {
  label: string;
  current: SplitBucket | null;
  previous: SplitBucket | null;
  /** Either side rests on fewer than `SMALL_SAMPLE_MATCHES`. */
  smallSample: boolean;
}

/**
 * Pairs two sides' buckets by label, in `order` (every label either side
 * has), so a day played in only one period still shows, empty on the other.
 */
export function pairBuckets(
  current: readonly SplitBucket[],
  previous: readonly SplitBucket[],
  order: readonly string[],
): ComparedBucket[] {
  const find = (side: readonly SplitBucket[], label: string) =>
    side.find((b) => b.label === label) ?? null;
  return order.flatMap((label) => {
    const now = find(current, label);
    const before = find(previous, label);
    if (!now && !before) return [];
    return [
      {
        label,
        current: now,
        previous: before,
        smallSample:
          (now?.played ?? 0) < SMALL_SAMPLE_MATCHES ||
          (before?.played ?? 0) < SMALL_SAMPLE_MATCHES,
      },
    ];
  });
}
