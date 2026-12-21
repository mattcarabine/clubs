import {
  DataTable,
  type DataTableColumn,
  SmallSampleTag,
  StandingWord,
} from "~/components";
import { JOB_WORDS } from "~/lib/domain";
import { formatDecimal, formatPercentage, NO_VALUE } from "~/lib/number-format";
import type { JobProfile } from "~/stats";
import {
  EVENT_STATS,
  type EventStatId,
  formatEventStat,
  INFLUENCE,
} from "~/stats/event-stats";
import { isSmallJobSample } from "~/stats/jobs";

/** One figure down the side, read off each Job across the top. */
type Row = {
  id: string;
  label: string;
  cell: (profile: JobProfile) => React.ReactNode;
};

const TOTAL_ROWS: readonly Row[] = [
  {
    id: "played",
    label: "Played",
    cell: ({ totals }) => (
      <span className="inline-flex flex-col items-end gap-1">
        {totals.appearances}
        {isSmallJobSample(totals.appearances) && <SmallSampleTag />}
      </span>
    ),
  },
  {
    id: "win",
    label: "Win %",
    cell: (p) => formatPercentage(p.winPercentage),
  },
  {
    id: "rating",
    label: "Average rating",
    cell: (p) => formatDecimal(p.totals.averageRating),
  },
  {
    id: "ga90",
    label: "Goals + assists per 90",
    cell: (p) => formatDecimal(p.totals.goalContributionsPer90, 2),
  },
];

/** An Event Stat in one Job over the same figure for an opponent doing it. */
function statRow(id: EventStatId): Row {
  return {
    id,
    label: EVENT_STATS[id].label,
    cell: ({ lines }) => {
      const line = lines?.[id];
      if (!line || line.value === null) return NO_VALUE;
      return (
        <span className="inline-flex flex-col items-end gap-0.5">
          <span className="text-ink">{formatEventStat(id, line.value)}</span>
          {line.yardstick !== null && (
            <span className="flex flex-wrap items-center justify-end gap-x-1.5 text-ink-muted text-xs">
              {`vs ${formatEventStat(id, line.yardstick)}`}
              {line.standing && <StandingWord standing={line.standing} />}
            </span>
          )}
        </span>
      );
    },
  };
}

const STAT_ROWS: readonly Row[] = [...INFLUENCE.adds, ...INFLUENCE.costs].map(
  statRow,
);

/**
 * "Job by job" (CLUBS-107): the Jobs a Squad Member did side by side, one
 * column each, most done first. Each figure sits over the opposing humans'
 * in that same Job, so a column says how well they do it and a row says what
 * changes when they move.
 */
export function JobTable({ jobs }: { jobs: readonly JobProfile[] }) {
  const hasLines = jobs.some((p) => p.lines);
  const columns: DataTableColumn<Row>[] = [
    {
      id: "stat",
      header: "Stat",
      // Narrow on phones, so two Jobs fit side by side without scrolling.
      cell: (row) => (
        <span className="block max-w-24 whitespace-normal sm:max-w-none">
          {row.label}
        </span>
      ),
    },
    ...jobs.map(
      (profile): DataTableColumn<Row> => ({
        id: profile.job,
        header: JOB_WORDS[profile.job].label,
        align: "right",
        cell: (row) => row.cell(profile),
      }),
    ),
  ];
  return (
    <DataTable
      caption="Job by job"
      columns={columns}
      rows={hasLines ? [...TOTAL_ROWS, ...STAT_ROWS] : TOTAL_ROWS}
      rowKey={(row) => row.id}
    />
  );
}
