import { formatPercentage } from "~/lib/number-format";
import type { RecordSummary } from "~/stats/summaries";

export type RecordStripProps = {
  record: Pick<
    RecordSummary,
    "wins" | "draws" | "losses" | "goalsFor" | "goalsAgainst" | "winPercentage"
  >;
};

/**
 * The record over a set of Matches (what a filter selects, or every meeting
 * with an Opponent): the W-D-L in big numerals, then the Win % ("33% won",
 * CLUBS-98) and the goals either way.
 */
export function RecordStrip({ record }: RecordStripProps) {
  const { wins, draws, losses, goalsFor, goalsAgainst, winPercentage } = record;
  return (
    <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
      <p className="font-display font-extrabold text-4xl leading-none">
        <span className="sr-only">{`Won ${wins}, drawn ${draws}, lost ${losses}`}</span>
        <span aria-hidden className="flex gap-4">
          <RecordCount value={wins} letter="W" />
          <RecordCount value={draws} letter="D" />
          <RecordCount value={losses} letter="L" />
        </span>
      </p>
      <p className="text-ink-soft">
        {winPercentage !== null && (
          <>
            <span className="font-semibold text-ink">
              {formatPercentage(winPercentage)} won
            </span>
            ,{" "}
          </>
        )}
        {goalsFor} scored, {goalsAgainst} conceded
      </p>
    </div>
  );
}

function RecordCount({ value, letter }: { value: number; letter: string }) {
  return (
    <span>
      {value}
      <span className="ml-0.5 text-2xl text-ink-muted">{letter}</span>
    </span>
  );
}
