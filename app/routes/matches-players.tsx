import { Link } from "react-router";

import { formatDecimal } from "~/lib/number-format";
import { playerPath } from "~/lib/paths";
import type { LeaderboardRow } from "~/stats";

const FIGURES: { header: string; value: (row: LeaderboardRow) => string }[] = [
  { header: "Played", value: (row) => String(row.appearances) },
  { header: "Goals", value: (row) => String(row.goals) },
  { header: "Assists", value: (row) => String(row.assists) },
  { header: "Rating", value: (row) => formatDecimal(row.averageRating) },
];

/**
 * Everyone who played in the lead Session, the best rated first. A short,
 * fixed table that fits a phone: the Session page has the sortable one.
 */
export function SessionPlayers({
  players,
}: {
  players: readonly LeaderboardRow[];
}) {
  const ranked = [...players].sort(
    (a, b) => (b.averageRating ?? -1) - (a.averageRating ?? -1),
  );
  return (
    <table className="w-full">
      <caption className="sr-only">
        Everyone who played, best rated first
      </caption>
      <thead>
        <tr className="border-shale-700 border-b text-ink-muted text-sm">
          <th scope="col" className="pb-2 text-left font-medium">
            Player
          </th>
          {FIGURES.map(({ header }) => (
            <th
              key={header}
              scope="col"
              className="pb-2 pl-3 text-right font-medium"
            >
              {header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {ranked.map((player) => (
          <tr key={player.playerId} className="border-shale-700 border-b">
            <th scope="row" className="py-2.5 text-left font-semibold">
              <Link
                to={playerPath(player.playerId)}
                className="wrap-anywhere hover:underline"
              >
                {player.name}
              </Link>
              {player.former && (
                <span className="ml-2 font-normal text-ink-muted text-sm">
                  Former
                </span>
              )}
            </th>
            {FIGURES.map(({ header, value }) => (
              <td
                key={header}
                className="py-2.5 pl-3 text-right tabular last:font-bold"
              >
                {value(player)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
