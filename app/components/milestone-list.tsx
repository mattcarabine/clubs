import { Link } from "react-router";

import { matchPath, playerPath } from "~/lib/paths";
import type { MilestoneEntry } from "~/stats/milestones-query";

import { LondonTime } from "./london-time";

/** What a list shows of a stored Milestone. */
export type MilestoneItemData = Pick<
  MilestoneEntry,
  "id" | "playerId" | "name" | "title" | "comment" | "match"
>;

type MilestoneListProps = {
  /** In the order to show them. */
  milestones: readonly MilestoneItemData[];
  /** The Match each came in; off where the page already shows it. */
  showMatch?: boolean;
  /** Whose it is, linked to their profile; off on the profile itself. */
  showName?: boolean;
};

/**
 * Milestones, one line each where there is room: whose it is and what it was,
 * then the comment and the Match it came in.
 */
export function MilestoneList({
  milestones,
  showMatch = true,
  showName = true,
}: MilestoneListProps) {
  return (
    <ul className="divide-y divide-shale-700">
      {milestones.map((milestone) => (
        <li
          key={milestone.id}
          className="wrap-anywhere grid gap-x-6 gap-y-0.5 py-2.5 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
        >
          <p className="font-bold leading-snug">
            {showName && (
              <>
                <Subject milestone={milestone} />:{" "}
              </>
            )}
            {milestone.title}
          </p>
          <div className="text-base text-ink-soft leading-snug">
            <p>{milestone.comment}</p>
            {showMatch && <MatchLink match={milestone.match} />}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** A Squad Member's name, linked to their profile, or Our Club's. */
function Subject({
  milestone: { playerId, name },
}: {
  milestone: MilestoneItemData;
}) {
  if (!playerId) return name;
  return (
    <Link to={playerPath(playerId)} className="hover:underline">
      {name}
    </Link>
  );
}

function MatchLink({ match }: { match: MilestoneItemData["match"] }) {
  return (
    <Link
      to={matchPath(match.matchId)}
      className="mt-0.5 inline-block text-ink-muted text-sm hover:text-ink hover:underline"
    >
      {`${match.goalsFor}–${match.goalsAgainst} v ${match.opponent.name}, `}
      <LondonTime date={match.playedAt} format="day" />
    </Link>
  );
}
