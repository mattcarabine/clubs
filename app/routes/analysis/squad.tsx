/**
 * Analysis's "Squad members": how each of them plays in each Job (CLUBS-107)
 * and how much our results depend on it, once they have done the Job often
 * enough to judge (CLUBS-110).
 */
import {
  DataTable,
  type DataTableColumn,
  EmptyState,
  numberColumn,
  SectionHeading,
  SmallSampleTag,
} from "~/components";
import { JOB_WORDS, jobLabel } from "~/lib/domain";
import {
  formatDecimal,
  formatPercentage,
  formatPointsGap,
} from "~/lib/number-format";
import { playerJobPath } from "~/lib/paths";
import { SMALL_JOB_SAMPLE } from "~/stats/jobs";
import {
  PLAYER_SPLIT_STATS,
  type PlayerSplitRow,
  type PlayerSplits,
} from "~/stats/outcome-split";

export function SquadSection({ players }: { players: PlayerSplits }) {
  const { rows, tooFew } = players;
  return (
    <section aria-label="Squad Members" className="flex flex-col gap-4">
      <SectionHeading
        title="Squad members"
        subtitle="How each squad member plays, and how much our results depend on it. Someone who has done more than one job has a row for each."
      />
      {rows.length > 0 && (
        <dl
          aria-label="Key"
          className="grid gap-x-4 gap-y-1 text-ink-muted text-sm sm:grid-cols-[auto_1fr]"
        >
          {SQUAD_KEY.map(([term, meaning]) => (
            <div key={term} className="contents">
              <dt className="font-semibold text-ink-soft">{term}</dt>
              <dd className="mb-1 sm:mb-0">{meaning}</dd>
            </div>
          ))}
        </dl>
      )}
      <DataTable
        caption="Squad Members in Wins against draws and defeats"
        columns={PLAYER_COLUMNS}
        rows={rows}
        rowKey={(r) => `${r.playerId}-${r.job}`}
        rowHref={(r) => playerJobPath(r.playerId, r.job)}
        initialSort={{ columnId: "swing", direction: "desc" }}
        empty={
          <EmptyState
            title="Not enough matches yet"
            description={`Nobody has played ${SMALL_JOB_SAMPLE} matches in one job in these filters. They appear here once they have.`}
          />
        }
      />
      {tooFew.length > 0 && (
        <p className="text-ink-muted text-sm">
          {`Left out with fewer than ${SMALL_JOB_SAMPLE} matches in a job: ${tooFew.map((p) => `${p.name} ${JOB_WORDS[p.job].where} (${p.appearances})`).join(", ")}.`}
        </p>
      )}
    </section>
  );
}

/** What the Squad members table's own stats mean, in plain words. */
const SQUAD_KEY: readonly [string, string][] = [
  [
    "Swing",
    "How much more often we win when they play above their usual level than below it. Big means our results follow their form.",
  ],
  ["Floor", "The rating they hit in 4 of 5 matches. High is reliably good."],
  ["Spread", "How much their ratings go up and down. Low is steady."],
  [
    "W and D/L",
    "Their stats in wins, and in draws and defeats, per 90 minutes.",
  ],
];

/**
 * Swing (CLUBS-70) leads, so a phone shows it beside the name: our Win %
 * when they rate above their own average against below it.
 */
const SWING_COLUMNS: DataTableColumn<PlayerSplitRow>[] = [
  {
    ...numberColumn("swing", "Swing", (r) => r.swing.gap),
    cell: ({ swing }) => (
      <span className="inline-flex flex-col items-end gap-1">
        {formatPointsGap(swing.gap)}
        {swing.smallSample && <SmallSampleTag />}
      </span>
    ),
  },
  numberColumn(
    "swing-above",
    "Win % above avg",
    (r) => r.swing.above.winPercentage,
    formatPercentage,
  ),
  numberColumn(
    "swing-below",
    "Win % below avg",
    (r) => r.swing.below.winPercentage,
    formatPercentage,
  ),
  // Consistency (CLUBS-74): how good on a bad night, and how steady.
  {
    ...numberColumn("floor", "Floor", (r) => r.consistency.floor),
    cell: ({ consistency }) => (
      <span className="inline-flex flex-col items-end gap-1">
        {formatDecimal(consistency.floor)}
        {consistency.smallSample && <SmallSampleTag />}
      </span>
    ),
  },
  numberColumn(
    "spread",
    "Spread",
    (r) => r.consistency.spread,
    (v) => formatDecimal(v, 2),
  ),
];

/** The Squad Member with the Job the row is about under their name. */
const memberInJobColumn: DataTableColumn<PlayerSplitRow> = {
  id: "name",
  header: "Squad member",
  cell: (r) => (
    <span className="flex flex-col items-start">
      {r.former ? `${r.name} (former)` : r.name}
      <span className="font-normal text-ink-muted text-xs">
        {jobLabel(r.job)}
      </span>
    </span>
  ),
};

const PLAYER_COLUMNS: DataTableColumn<PlayerSplitRow>[] = [
  memberInJobColumn,
  ...SWING_COLUMNS,
  ...PLAYER_SPLIT_STATS.flatMap((stat) =>
    (["wins", "dropped"] as const).map((side) =>
      numberColumn<PlayerSplitRow, number | null>(
        `${stat.id}-${side}`,
        `${stat.short} ${side === "wins" ? "W" : "D/L"}`,
        (r) => stat.value(r[side]),
        stat.format,
      ),
    ),
  ),
];
