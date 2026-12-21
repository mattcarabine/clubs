import {
  useLocation,
  useNavigation,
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
};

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
export function FilterBar(props: FilterBarProps) {
  const [, setSearchParams] = useSearchParams();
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
    });
  const updateFilter = (change: (filter: StatsFilter) => StatsFilter) =>
    apply((params) =>
      writeStatsFilter(params, change(parseStatsFilter(params))),
    );
  const setDates = (dates: DateRange) => updateFilter((f) => ({ ...f, dates }));

  const sourceToggle = source !== undefined && (
    <ChipGroup label="Source">
      {STATS_SOURCES.map((option) => (
        <Chip
          key={option}
          pressed={source === option}
          onClick={() => apply((params) => writeStatsSource(params, option))}
        >
          {STATS_SOURCE_LABEL[option]}
        </Chip>
      ))}
    </ChipGroup>
  );

  if (source === "ea") {
    return (
      <section
        aria-label="Stats filters"
        aria-busy={pending !== null}
        className="mb-6 border-shale-700 border-t-2 bg-shale-900"
      >
        <ScrollRail className={RAIL_PADDING}>{sourceToggle}</ScrollRail>
        {/* Under the rail, so phones never scroll the note out of view. */}
        <p className="max-w-md px-3 pb-3 text-ink-muted text-sm leading-snug sm:px-4">
          EA's own totals, including Matches from before tracking began. The
          Match filters don't apply to them, and they can't be split by job.
        </p>
      </section>
    );
  }

  return (
    <section
      aria-label="Stats filters"
      aria-busy={pending !== null}
      className="mb-6 border-shale-700 border-t-2 bg-shale-900"
    >
      <ScrollRail className={RAIL_PADDING}>
        {sourceToggle}

        <ChipGroup label="Match Type">
          {MATCH_TYPES.map((type) => {
            const selected = filter.matchTypes.includes(type);
            return (
              <Chip
                key={type}
                pressed={selected}
                // The last selected Match Type cannot be turned off.
                disabled={selected && filter.matchTypes.length === 1}
                onClick={() => updateFilter((f) => toggleMatchType(f, type))}
              >
                {type}
              </Chip>
            );
          })}
        </ChipGroup>

        <ChipGroup label="Dates">
          <DateRangePicker
            value={filter.dates}
            firstMatchDate={firstMatchDate}
            onApply={setDates}
          />
        </ChipGroup>
      </ScrollRail>
    </section>
  );
}

const RAIL_PADDING = "px-3 py-3 sm:px-4";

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
