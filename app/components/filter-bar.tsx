import { type RefObject, useEffect, useRef } from "react";
import {
  useLocation,
  useNavigation,
  useNavigationType,
  useRouteLoaderData,
  useSearchParams,
} from "react-router";

import type { loader as rootLoader } from "~/root";

import {
  type DateRange,
  MATCH_TYPES,
  parseStatsFilter,
  type StatsFilter,
  toggleMatchType,
  writeStatsFilter,
} from "~/stats/filter";
import {
  parseStatsSource,
  STATS_SOURCE_LABEL,
  STATS_SOURCES,
  type StatsSource,
  writeStatsSource,
} from "~/stats/source";

import { Chip, ChipGroup } from "./chip";
import { DateRangePicker } from "./date-range-picker";
import { ScrollRail } from "./scroll-rail";

type FilterBarProps = {
  /** The page's current filter, parsed in its loader with `statsFilterFromRequest`. */
  filter: StatsFilter;
  /**
   * Shows the Recorded / EA totals toggle with this value (from
   * `statsSourceFromRequest`). On EA totals the Match filters are hidden,
   * because EA's totals cannot be narrowed.
   */
  source?: StatsSource;
  /** The space around it: under a heading, or beside one. */
  className?: string;
};

/** Marks a navigation the FilterBar made, in its history entry's state. */
const FILTER_CHANGED = { filterChanged: true };

/**
 * Keeps the bar on screen after a change to it. The page holds its scroll
 * position, so content above the bar that comes or goes (the Matches page's
 * lead Session) would otherwise carry the bar out of view.
 */
function useStaysInView(ref: RefObject<HTMLElement | null>) {
  const { key, state } = useLocation();
  const type = useNavigationType();
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per navigation.
  useEffect(() => {
    if (type === "POP" || !state?.filterChanged) return;
    ref.current?.scrollIntoView({ block: "nearest" });
  }, [key]);
}

/**
 * The global stats filter: Match Types and date range. Every change rewrites
 * the URL, so the page's loader reruns with the new filter and the view can
 * be shared.
 *
 * With a `source`, it leads with the Recorded / EA totals toggle.
 *
 * While a filter change is loading, the chips show the pending URL and the
 * next change builds on it, so quick successive clicks all count.
 */
export function FilterBar({ className = "mb-8", ...props }: FilterBarProps) {
  const [, setSearchParams] = useSearchParams();
  const bar = useRef<HTMLElement>(null);
  useStaysInView(bar);
  const pending = usePendingSearchParams();
  const filter = pending ? parseStatsFilter(pending) : props.filter;
  const firstMatchDate = useFirstMatchDate();
  const source =
    pending && props.source !== undefined
      ? parseStatsSource(pending)
      : props.source;

  const apply = (write: (params: URLSearchParams) => URLSearchParams) =>
    setSearchParams((current) => write(pending ?? current), {
      preventScrollReset: true,
      state: FILTER_CHANGED,
    });
  const updateFilter = (change: (filter: StatsFilter) => StatsFilter) =>
    apply((params) =>
      writeStatsFilter(params, change(parseStatsFilter(params))),
    );
  const setDates = (dates: DateRange) => updateFilter((f) => ({ ...f, dates }));

  return (
    <section
      ref={bar}
      aria-label="Stats filters"
      aria-busy={pending !== null}
      className={`min-w-0 scroll-mt-32 scroll-mb-8 ${className}`}
    >
      <ScrollRail>
        {source !== undefined && (
          <ChipGroup label="Source" hideLabel>
            {STATS_SOURCES.map((option) => (
              <Chip
                key={option}
                pressed={source === option}
                onClick={() =>
                  apply((params) => writeStatsSource(params, option))
                }
              >
                {STATS_SOURCE_LABEL[option]}
              </Chip>
            ))}
          </ChipGroup>
        )}
        {source !== "ea" && (
          <>
            <ChipGroup label="Match type" hideLabel>
              {MATCH_TYPES.map((type) => {
                const selected = filter.matchTypes.includes(type);
                return (
                  <Chip
                    key={type}
                    pressed={selected}
                    // The last selected Match Type cannot be turned off.
                    disabled={selected && filter.matchTypes.length === 1}
                    onClick={() =>
                      updateFilter((f) => toggleMatchType(f, type))
                    }
                  >
                    {type}
                  </Chip>
                );
              })}
            </ChipGroup>

            <ChipGroup label="Dates" hideLabel>
              <DateRangePicker
                value={filter.dates}
                firstMatchDate={firstMatchDate}
                onApply={setDates}
              />
            </ChipGroup>
          </>
        )}
      </ScrollRail>
      {source === "ea" && (
        // Under the rail, so phones never scroll the note out of view.
        <p className="mt-2 max-w-md text-ink-muted text-sm leading-snug">
          EA's own totals, including matches from before this site started. The
          match filters don't apply to them, and they can't be split by job.
        </p>
      )}
    </section>
  );
}

/** The first Match's date from the root loader, for the date picker. */
function useFirstMatchDate() {
  return useRouteLoaderData<typeof rootLoader>("root")?.firstMatchDate ?? null;
}

/** The search params of a navigation to this same page that is still loading, else null. */
function usePendingSearchParams(): URLSearchParams | null {
  const { pathname } = useLocation();
  const { location } = useNavigation();
  return location?.pathname === pathname
    ? new URLSearchParams(location.search)
    : null;
}
