import { readFileSync } from "node:fs";
import path from "node:path";

import { fixtureFileName } from "../../app/ea/endpoints.ts";
import { FIXTURES_DIR, OUR_CLUB_ID } from "./match-builders.ts";

/**
 * The recorded current-season leaderboard with Our Club's `gamesPlayed` set,
 * for `fakeEa.setPayload("currentSeasonLeaderboard/search", ...)`. `stats`
 * sets any other of Our Club's fields, e.g. `currentDivision`: EA's Division
 * (1 = Elite to 6 = Division 5), 3 (Division 2) in the recording.
 */
export function leaderboardWithGamesPlayed(
  gamesPlayed: number,
  stats: Record<string, number> = {},
): Record<string, unknown>[] {
  const file = fixtureFileName({
    endpoint: "currentSeasonLeaderboard/search",
    variant: "",
  });
  const clubs: Record<string, unknown>[] = JSON.parse(
    readFileSync(path.join(FIXTURES_DIR, file), "utf8"),
  );
  // EA sends every number as a string.
  const ours = Object.fromEntries(
    Object.entries({ ...stats, gamesPlayed }).map(([key, value]) => [
      key,
      String(value),
    ]),
  );
  return clubs.map((club) =>
    club.clubId === OUR_CLUB_ID ? { ...club, ...ours } : club,
  );
}
