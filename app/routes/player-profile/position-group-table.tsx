import { DataTable, type DataTableColumn, EmptyState } from "~/components";
import type { PositionGroup } from "~/lib/domain";
import { formatDecimal } from "~/lib/number-format";
import type { PositionGroupSplit } from "~/stats";

const TAG =
  "clip-slant ml-2 px-1.5 py-0.5 font-display font-bold text-xs uppercase tracking-wide [--slant:0.2rem]";

/**
 * The row header, with a "Main" badge on the Main Position. The highlight is
 * never colour alone: the highlighted row is the Main Position's, or, when
 * the page shows another position, the one tagged "Showing".
 */
function groupColumn(
  main: PositionGroup | null,
  counted: PositionGroup | null,
): DataTableColumn<PositionGroupSplit> {
  return {
    id: "group",
    header: "Position Group",
    cell: (r) => (
      <>
        {r.positionGroup ?? "Unknown"}
        {main !== null && r.positionGroup === main && (
          <span className={`${TAG} bg-rave text-shale-950`}>Main</span>
        )}
        {counted !== null &&
          counted !== main &&
          r.positionGroup === counted && (
            <span className={`${TAG} bg-sound-700 text-ink`}>Showing</span>
          )}
      </>
    ),
  };
}

const STAT_COLUMNS: DataTableColumn<PositionGroupSplit>[] = [
  {
    id: "apps",
    header: "Played",
    align: "right",
    cell: (r) => r.appearances,
    sortValue: (r) => r.appearances,
  },
  {
    id: "rating",
    header: "Avg rating",
    align: "right",
    cell: (r) => formatDecimal(r.averageRating),
    sortValue: (r) => r.averageRating,
  },
  {
    id: "ga",
    header: "G+A",
    align: "right",
    cell: (r) => r.goalContributions,
    sortValue: (r) => r.goalContributions,
  },
];

type PositionGroupTableProps = {
  rows: readonly PositionGroupSplit[];
  /** Their Main Position (CLUBS-82), marked; the rows themselves are never filtered. */
  main: PositionGroup | null;
  /** The one Position Group the page counts, highlighted; null when every one counts. */
  counted: PositionGroup | null;
};

/**
 * Appearances, average rating and G+A for each Position Group played: the
 * overview, so it lists every group whichever one the page counts, marking
 * the Main Position (where they play now).
 */
export function PositionGroupTable({
  rows,
  main,
  counted,
}: PositionGroupTableProps) {
  return (
    <DataTable
      caption="By Position Group"
      columns={[groupColumn(main, counted), ...STAT_COLUMNS]}
      rows={rows}
      rowKey={(r) => r.positionGroup ?? "unknown"}
      highlight={(r) => counted !== null && r.positionGroup === counted}
      empty={
        <EmptyState
          title="No Appearances"
          description="Widen the filters to see where this Squad Member has played."
        />
      }
    />
  );
}
