/**
 * "Who we're up against" (CLUBS-110): our Win % by how many humans the
 * Opponent fielded (CLUBS-49) and by how strong it was (CLUBS-29), the two
 * things that change our results most.
 */
import { ChartFrame, SectionHeading, WinRateBarChart } from "~/components";
import { formatCount } from "~/lib/number-format";
import { type GroupedResults, MIN_SPLIT_MATCHES } from "~/stats/outcome-split";
import { STRENGTH_GAP } from "~/stats/skill-rating";

export function OpponentsSection({
  byHumans,
  byStrength,
}: {
  byHumans: GroupedResults;
  byStrength: GroupedResults;
}) {
  if (byHumans.groups.length === 0 && byStrength.groups.length === 0) {
    return null;
  }
  return (
    <section aria-label="Who we're up against">
      <SectionHeading
        title="Who we're up against"
        subtitle="How often we win, by how many humans the opponent has and how strong they are. Matches played in brackets."
      />
      <div className="grid gap-4 lg:grid-cols-2 lg:gap-x-6">
        <WinRatePanel
          title="By opponent humans"
          label="Win % by opponent humans"
          results={byHumans}
          leftOutReason="where EA didn't list the opponent's players"
        />
        <WinRatePanel
          title="By opponent strength"
          subtitle={`Stronger opponents were rated ${STRENGTH_GAP}+ above us before kick-off, weaker ${STRENGTH_GAP}+ below, similar in between.`}
          label="Win % by opponent strength"
          results={byStrength}
          leftOutReason="without skill ratings from before kick-off"
        />
      </div>
    </section>
  );
}

/** One grouping's Win % bars, then which Matches they leave out. */
function WinRatePanel({
  title,
  subtitle,
  label,
  results: { groups, hidden, leftOut },
  leftOutReason,
}: {
  title: string;
  subtitle?: string;
  /** Names the chart for screen readers. */
  label: string;
  results: GroupedResults;
  /** Follows "3 matches", for the ones in no group. */
  leftOutReason: string;
}) {
  const notes: string[] = [];
  if (leftOut > 0) {
    notes.push(
      `${formatCount(leftOut, "match", "matches")} ${leftOutReason} ${leftOut === 1 ? "is" : "are"} left out.`,
    );
  }
  if (hidden.length > 0) {
    notes.push(
      `Hidden with fewer than ${MIN_SPLIT_MATCHES} matches: ${hidden.map((h) => `${h.label} (${h.played})`).join(", ")}.`,
    );
  }
  return (
    <ChartFrame title={title} subtitle={subtitle}>
      {groups.length > 0 ? (
        <WinRateBarChart label={label} buckets={groups} />
      ) : (
        <p className="text-ink-soft text-sm">
          {`Each group needs at least ${MIN_SPLIT_MATCHES} matches to show.`}
        </p>
      )}
      {notes.length > 0 && (
        <p className="mt-3 text-ink-muted text-sm">{notes.join(" ")}</p>
      )}
    </ChartFrame>
  );
}
