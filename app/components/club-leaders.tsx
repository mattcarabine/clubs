import { Link } from "react-router";

import { playerPath } from "~/lib/paths";
import type { Leader, LeaderBoard } from "~/stats/club-leaders";

import { SectionHeading } from "./headings";

/** The columns after the leader's, which phones have no room for. */
const RUNNERS_UP = ["Second", "Third"] as const;

/**
 * Who leads Our Club in each career stat (CLUBS-51), one row per stat: the
 * leader's name and figure, then the next two from `sm`. Hidden with no
 * boards.
 */
export function ClubLeaders({
  boards,
  title = "Club leaders",
  subtitle,
}: {
  boards: readonly LeaderBoard[];
  title?: string;
  subtitle?: string;
}) {
  if (boards.length === 0) return null;
  return (
    <section aria-label={title} className="min-w-0">
      <SectionHeading title={title} subtitle={subtitle} />
      <table className="w-full table-fixed text-left text-base">
        <caption className="sr-only">{title}</caption>
        <thead>
          <tr className="border-shale-600 border-b text-ink-muted text-sm">
            <th scope="col" className="w-[45%] py-2 font-medium sm:w-[28%]">
              Stat
            </th>
            <th scope="col" className="py-2 font-medium">
              Leader
            </th>
            {RUNNERS_UP.map((place) => (
              <th
                key={place}
                scope="col"
                className="hidden py-2 pl-3 font-medium sm:table-cell"
              >
                {place}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {boards.map(({ stat, label, leaders: [leader, ...rest] }) => (
            <tr key={stat} className="border-shale-700 border-b">
              <th
                scope="row"
                className="py-2.5 pr-3 font-medium text-ink-soft leading-snug"
              >
                {label}
              </th>
              <td className="py-2.5">
                <LeaderEntry entry={leader} first />
              </td>
              {RUNNERS_UP.map((place, i) => (
                <td key={place} className="hidden py-2.5 pl-3 sm:table-cell">
                  {rest[i] && <LeaderEntry entry={rest[i]} />}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function LeaderEntry({
  entry,
  first = false,
}: {
  entry: Leader;
  first?: boolean;
}) {
  return (
    <span className="flex items-baseline justify-between gap-2">
      <Link
        to={playerPath(entry.playerId)}
        className={`min-w-0 truncate hover:underline ${first ? "font-bold" : "text-ink-soft"}`}
      >
        {entry.name}
      </Link>
      <span className={`tabular ${first ? "font-bold" : "text-ink-soft"}`}>
        {entry.figure}
      </span>
    </span>
  );
}
