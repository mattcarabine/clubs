import { DataTable, type DataTableColumn, SmallSampleTag } from "~/components";
import {
  formatDecimal,
  formatPercentage,
  formatPointsGap,
} from "~/lib/number-format";
import {
  PLAYER_SPLIT_STATS,
  type PlayerOutcomeSplit,
  type PlayerSplitStat,
  type Swing,
} from "~/stats/outcome-split";
import type { Consistency } from "~/stats/rating-context";

type OutcomeSplitPanelProps = {
  split: PlayerOutcomeSplit;
  swing: Swing;
  consistency: Consistency;
};

/**
 * "Wins vs draws and defeats" (CLUBS-25): the Squad Member's stats in Wins
 * beside the same stats in Dropped Points, over the Appearances the profile
 * counts.
 * The profile shows it only when there are Appearances to split.
 */
export function OutcomeSplitPanel({
  split,
  swing,
  consistency,
}: OutcomeSplitPanelProps) {
  const statColumns: DataTableColumn<PlayerSplitStat>[] = [
    { id: "stat", header: "Stat", cell: (s) => s.label },
    {
      id: "wins",
      header: "Wins",
      align: "right",
      cell: (s) => s.format(s.value(split.wins)),
    },
    {
      id: "dropped",
      header: "Draws and defeats",
      align: "right",
      cell: (s) => s.format(s.value(split.dropped)),
    },
  ];

  return (
    <>
      <SwingLine swing={swing} />
      <ConsistencyLine consistency={consistency} />
      <DataTable
        caption="Wins against draws and defeats"
        columns={statColumns}
        rows={PLAYER_SPLIT_STATS}
        rowKey={(s) => s.id}
      />
    </>
  );
}

/**
 * Swing (CLUBS-70) in a sentence: "We win 70% when they play above their
 * average and 30% when below (a Swing of +40 pts)". Nothing until both sides
 * have enough Matches.
 */
function SwingLine({ swing }: { swing: Swing }) {
  if (swing.gap === null) return null;
  return (
    <p className="mb-4 flex flex-wrap items-center gap-2 text-ink-soft text-sm">
      <span>
        We win {formatPercentage(swing.above.winPercentage)} when they play
        above their average and {formatPercentage(swing.below.winPercentage)}{" "}
        when below (a Swing of{" "}
        <strong className="text-ink">{formatPointsGap(swing.gap)}</strong>).
      </span>
      {swing.smallSample && <SmallSampleTag />}
    </p>
  );
}

/**
 * Floor and Spread (CLUBS-74) in a sentence: "They rate 7.2 or better in 4
 * of 5 Matches, give or take 0.45." Nothing under 5 rated Appearances.
 */
function ConsistencyLine({ consistency }: { consistency: Consistency }) {
  const { floor, spread, smallSample } = consistency;
  if (floor === null || spread === null) return null;
  return (
    <p className="mb-4 flex flex-wrap items-center gap-2 text-ink-soft text-sm">
      <span>
        They rate <strong className="text-ink">{formatDecimal(floor)}</strong>{" "}
        or better in 4 of 5 Matches, give or take {formatDecimal(spread, 2)}.
      </span>
      {smallSample && <SmallSampleTag />}
    </p>
  );
}
