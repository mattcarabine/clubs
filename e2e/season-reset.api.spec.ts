/**
 * CLUBS-108: Season Reviews are gone. When EA resets its season totals, we
 * keep recording them, and write and announce nothing.
 */
import { leaderboardWithGamesPlayed } from "./support/leaderboard.ts";
import { win } from "./support/match-builders.ts";
import { expect, test } from "./support/test.ts";

test("a season reset is recorded, with no review written or posted, and an old review link is a 404", async ({
  request,
  fakeEa,
  fakeDiscord,
  triggerPoll,
  db,
}) => {
  await fakeEa.setPayload("clubs/matches", [], "leagueMatch");
  await fakeEa.addMatch(win());
  for (const gamesPlayed of [31, 1]) {
    await fakeEa.setPayload(
      "currentSeasonLeaderboard/search",
      leaderboardWithGamesPlayed(gamesPlayed),
    );
    await triggerPoll();
  }

  const leaderboards = (
    await db.rows<{ source: string; stats: string }>("snapshots")
  ).filter((row) => row.source === "currentSeasonLeaderboard/search");
  expect(leaderboards.map((row) => JSON.parse(row.stats).gamesPlayed)).toEqual([
    31, 1,
  ]);
  const jobs = await db.rows<{ kind: string }>("ai_jobs");
  expect(jobs.map((job) => job.kind)).not.toContain("season-review");
  expect(await fakeDiscord.requests()).toEqual([]);
  expect((await request.get("/seasons/1/review")).status()).toBe(404);
});
