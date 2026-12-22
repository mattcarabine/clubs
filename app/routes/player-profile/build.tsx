import { ChangeArrow, Disclosure, EmptyState, LondonTime } from "~/components";
import { formatOptional, NO_VALUE } from "~/lib/number-format";
import type { BuildChange } from "~/stats";

/** How many changes show before the rest is folded away. */
const CHANGES_SHOWN = 10;

type BuildProgressionProps = {
  /** Oldest first, as `buildHistory` returns it. */
  history: readonly BuildChange[];
};

/**
 * What EA has them built as now, then the latest changes of overall or
 * position, newest first, with older ones folded away: a squad member who
 * swaps builds between matches changes several times a night.
 */
export function BuildProgression({ history }: BuildProgressionProps) {
  const changes = [...history].reverse();
  const [current] = changes;
  if (!current) {
    return (
      <EmptyState
        title="No build history yet"
        description="Changes to their overall or position in EA will show here."
      />
    );
  }
  return (
    <>
      <p className="mb-4 text-ink-soft text-lg">
        Now {formatOptional(current.overall)} overall
        {current.position && `, playing ${current.position}`}.
      </p>
      <Changes changes={changes.slice(0, CHANGES_SHOWN)} />
      {changes.length > CHANGES_SHOWN && (
        <Disclosure
          label={`Earlier changes (${changes.length - CHANGES_SHOWN})`}
          className="mt-3"
        >
          <Changes changes={changes.slice(CHANGES_SHOWN)} />
        </Disclosure>
      )}
    </>
  );
}

function Changes({ changes }: { changes: readonly BuildChange[] }) {
  return (
    <ol className="divide-y divide-shale-700 border-shale-600 border-t">
      {changes.map((entry) => (
        <li
          key={entry.takenAt.getTime()}
          className="grid grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-x-3 py-2"
        >
          <span className="font-display font-extrabold text-3xl text-ink leading-none tabular">
            <span className="sr-only">Overall </span>
            {formatOptional(entry.overall)}
          </span>
          <span className="flex min-w-0 flex-wrap items-baseline gap-x-3">
            <span>{entry.position ?? NO_VALUE}</span>
            <span className="text-ink-muted text-sm">
              <LondonTime date={entry.takenAt} format="day" />
            </span>
          </span>
          <OverallChange change={entry.overallChange} />
        </li>
      ))}
    </ol>
  );
}

function OverallChange({ change }: { change: number | null }) {
  if (change === null || change === 0) return <span />;
  const up = change > 0;
  return (
    <span className={`font-semibold tabular ${up ? "text-win" : "text-loss"}`}>
      <ChangeArrow direction={up ? "up" : "down"} className="mr-1 text-xs" />
      {up ? `+${change}` : change}
    </span>
  );
}
