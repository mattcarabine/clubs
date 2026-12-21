import { Link } from "react-router";

import { EmptyState, LondonTime } from "~/components";
import { OUTCOME_VERB } from "~/lib/domain";
import { formatCount, formatDecimal } from "~/lib/number-format";
import { matchPath } from "~/lib/paths";
import type { SquadAppearance } from "~/stats";

type BestMatchesProps = {
  appearances: readonly SquadAppearance[];
};

/** The highest-rated Appearances, each linking to its Match. */
export function BestMatches({ appearances }: BestMatchesProps) {
  if (appearances.length === 0) {
    return (
      <EmptyState
        title="No rated matches"
        description="EA rated none of these matches."
      />
    );
  }
  return (
    <ol className="divide-y divide-shale-700 border-shale-600 border-t">
      {appearances.map((a) => (
        <li key={a.matchId}>
          <Link
            to={matchPath(a.matchId)}
            className="group grid grid-cols-[3.25rem_minmax(0,1fr)] items-baseline gap-x-2 py-2.5 hover:bg-shale-800"
          >
            <span className="font-display font-extrabold text-3xl text-ink leading-none tabular">
              <span className="sr-only">Rated </span>
              {formatDecimal(a.rating)}
            </span>
            <span className="min-w-0">
              <span className="wrap-anywhere block font-semibold text-ink group-hover:underline">
                {OUTCOME_VERB[a.outcome]} {a.goalsFor}–{a.goalsAgainst} v{" "}
                {a.opponentName}
              </span>
              <span className="block text-ink-muted text-sm">
                <LondonTime date={a.playedAt} format="day" />
                {contributions(a.goals, a.assists)}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}

/** ", 2 goals, 1 assist", or nothing. */
function contributions(goals: number, assists: number): string {
  return [
    goals > 0 && formatCount(goals, "goal", "goals"),
    assists > 0 && formatCount(assists, "assist", "assists"),
  ]
    .filter(Boolean)
    .map((part) => `, ${part}`)
    .join("");
}
