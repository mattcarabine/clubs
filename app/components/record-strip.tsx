import { formatPercentage } from "~/lib/number-format";
import type { RecordSummary } from "~/stats/summaries";

export type RecordStripProps = {
  record: Pick<
    RecordSummary,
    "wins" | "draws" | "losses" | "goalsFor" | "goalsAgainst" | "winPercentage"
  >;
};

/**
 * The record over a set of Matches (a Session, or what a filter selects): the
 * W-D-L as scoreboard numerals, the Win % on a club-blue tab ("33% won",
 * CLUBS-98) and the goals either way.
 */
export function RecordStrip({ record }: RecordStripProps) {
  const { wins, draws, losses, goalsFor, goalsAgainst, winPercentage } = record;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <p className="font-display font-extrabold text-3xl text-ink uppercase tabular leading-none">
        <span className="sr-only">{`Won ${wins}, drawn ${draws}, lost ${losses}`}</span>
        <span aria-hidden className="flex gap-3">
          <RecordCount value={wins} letter="W" />
          <RecordCount value={draws} letter="D" />
          <RecordCount value={losses} letter="L" />
        </span>
      </p>
      {winPercentage !== null && (
        <span className="clip-slant bg-sound-700 px-3 py-1 font-display font-extrabold text-base text-ink uppercase tabular leading-none tracking-wide [--slant:0.35rem]">
          {formatPercentage(winPercentage)} won
        </span>
      )}
      <p className="text-ink-soft text-sm">
        {goalsFor} scored, {goalsAgainst} conceded
      </p>
    </div>
  );
}

function RecordCount({ value, letter }: { value: number; letter: string }) {
  return (
    <span>
      {value}
      <span className="ml-0.5 text-ink-muted text-xl">{letter}</span>
    </span>
  );
}
