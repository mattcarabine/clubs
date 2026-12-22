/**
 * What was different about a Dropped Points Match (CLUBS-27): the stats in
 * which it was furthest from a typical Win, whichever way they went.
 */
import { SectionHeading, Tag } from "~/components";
import { formatCount } from "~/lib/number-format";
import type { Deviation, DroppedPointsReasons } from "~/stats";

export function DroppedPoints({
  reasons,
  names,
}: {
  reasons: DroppedPointsReasons;
  /** Whose stat each is. */
  names: Record<Deviation["club"], string>;
}) {
  return (
    <section aria-label="What was different from our wins">
      <SectionHeading
        title="What was different from our wins"
        subtitle={`The biggest gaps from the average of our ${formatCount(reasons.wins, "win", "wins")}, good or bad, per 90 minutes.`}
      />
      {reasons.deviations.length === 0 ? (
        <p className="text-ink-soft">
          Nothing stood out: every stat was about what we see in a win.
        </p>
      ) : (
        <ol
          aria-label="Biggest gaps from a typical win"
          className="divide-y divide-shale-700 border-shale-700 border-y"
        >
          {reasons.deviations.map(({ id, club, text }) => (
            <li
              key={id}
              className="flex flex-col items-start gap-x-4 gap-y-1 py-3 sm:flex-row sm:items-baseline sm:justify-between"
            >
              <p className="font-medium">{text}</p>
              <Tag>{names[club]}</Tag>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
