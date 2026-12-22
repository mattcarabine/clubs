/**
 * "Match stats": the two clubs' figures on one tape, the everyday ones first
 * and what Match Events add (CLUBS-86) folded away under them.
 */
import {
  Disclosure,
  SectionHeading,
  TaleOfTheTape,
  type TapeRow,
} from "~/components";
import { formatDecimal, formatPercentage } from "~/lib/number-format";
import type { MatchAppearance, MatchSides } from "~/stats";
import {
  ballLost,
  ballWon,
  type EventCounts,
  sumEventCounts,
} from "~/stats/event-stats";
import type { PlayerTotals } from "~/stats/summaries";

export function MatchStats({
  names,
  totals,
  ours,
  theirs,
}: {
  /** Our Club's name, then the Opponent's. */
  names: readonly [string, string];
  totals: MatchSides;
  ours: readonly MatchAppearance[];
  theirs: readonly MatchAppearance[];
}) {
  const detail = detailRows(ours, theirs);
  return (
    <>
      <SectionHeading title="Match stats" />
      <TaleOfTheTape
        caption="Match stats"
        names={names}
        rows={basicRows(totals)}
        right="opponent"
      />
      {detail && (
        <Disclosure label="More match stats" className="mt-4">
          <p className="mb-3 text-ink-muted text-sm">
            Each club's human players added up, not the computer-controlled
            ones.
          </p>
          <TaleOfTheTape
            caption="More match stats"
            names={names}
            rows={detail}
            right="opponent"
          />
        </Disclosure>
      )}
    </>
  );
}

function basicRows({ ours, theirs }: MatchSides): TapeRow[] {
  const row = (
    label: string,
    pick: (side: PlayerTotals) => number | null,
    format: (value: number) => string = String,
  ): TapeRow => ({
    label,
    values: [pick(ours), pick(theirs)],
    format,
    better: "higher",
  });
  return [
    row("Shots", (side) => side.shots),
    row("Pass %", (side) => side.passPercentage, formatPercentage),
    row("Tackles", (side) => side.tacklesMade),
    row("Saves", (side) => side.saves),
    row("Average rating", (side) => side.averageRating, formatDecimal),
  ];
}

/** What Match Events add (CLUBS-86): the tape's folded rows and the line-ups' Detail columns. */
export const DETAIL_STATS: readonly {
  label: string;
  abbr: string;
  pick: (counts: EventCounts) => number;
  better: TapeRow["better"];
}[] = [
  {
    label: "Shots on target",
    abbr: "OnT",
    pick: (c) => c.shotsOnTarget,
    better: "higher",
  },
  {
    label: "Through balls",
    abbr: "Thr",
    pick: (c) => c.throughBalls,
    better: "higher",
  },
  { label: "Dribbles", abbr: "Drb", pick: (c) => c.dribbles, better: "higher" },
  { label: "Ball won", abbr: "Won", pick: ballWon, better: "higher" },
  {
    label: "Interceptions",
    abbr: "Int",
    pick: (c) => c.interceptions,
    better: "higher",
  },
  { label: "Ball lost", abbr: "Lost", pick: ballLost, better: "lower" },
  {
    label: "Fouls",
    abbr: "Fls",
    pick: (c) => c.foulsConceded,
    better: "lower",
  },
];

/** The folded rows, or null unless both clubs' players have detail. */
function detailRows(
  ours: readonly MatchAppearance[],
  theirs: readonly MatchAppearance[],
): TapeRow[] | null {
  const [us, them] = [ours, theirs].map((side) =>
    sumEventCounts(side.map((a) => a.detail)),
  );
  if (!us || !them) return null;
  return [
    ...DETAIL_STATS,
    {
      label: "Yellow cards",
      pick: (c: EventCounts) => c.yellowCards,
      better: "lower" as const,
    },
  ].map(({ label, pick, better }) => ({
    label,
    values: [pick(us), pick(them)],
    format: String,
    better,
  }));
}
