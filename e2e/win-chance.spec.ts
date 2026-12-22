// page.evaluate callbacks run in the browser, so they need DOM types.
/// <reference lib="dom" />
import { readFileSync } from "node:fs";
import path from "node:path";

import type { Page } from "@playwright/test";

import { OPPONENT_RATINGS_VARIANT } from "../app/ea/endpoints.ts";
import { draw, FIXTURES_DIR, loss, win } from "./support/match-builders.ts";
import { against } from "./support/opponent.ts";
import { OUR_RATING, type RatedMatch, recordRated } from "./support/ratings.ts";
import { expect, test } from "./support/test.ts";

// CLUBS-30: Win Chance from the Skill Rating gap, on the Match page.

test.beforeEach(async ({ fakeEa }) => {
  // Only the Matches each test adds, so every count is exact.
  for (const variant of ["leagueMatch", "playoffMatch", "friendlyMatch"]) {
    await fakeEa.setPayload("clubs/matches", [], variant);
  }
});

const CHANCE_LABEL = "Our chance of winning before kick-off";

/** One of the facts under the score, by its label. */
function fact(page: Page, label: string) {
  return page
    .getByRole("main")
    .locator("header dl > div")
    .filter({ has: page.getByText(label, { exact: true }) })
    .getByRole("definition");
}

/** The Win Chance with its Billing: "50%, toss-up". */
function winChance(page: Page) {
  return fact(page, CHANCE_LABEL);
}

/** The Win Chance a Match page shows, as a number. */
async function matchChance(page: Page, matchId: string): Promise<number> {
  await page.goto(`/matches/${matchId}`);
  const text = await winChance(page).textContent();
  const percent = text?.match(/(\d+)%/)?.[1];
  expect(percent, text ?? "").toBeDefined();
  return Number(percent);
}

test("under 20 rated Matches the Elo estimate is used and labelled, and an unrated Match has none", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  await recordRated(fakeEa, triggerPoll, [
    // Elo: 50%, 50%, 91% and 9%, so 2.0 Wins expected.
    { gap: 0, build: win({ matchId: "30001" }) },
    { gap: 0, build: loss() },
    { gap: 400, build: win() },
    { gap: -400, build: draw() },
    { gap: 0, build: win({ matchType: "playoffMatch" }) },
    { gap: null, build: win({ matchId: "30009" }) },
  ]);

  await page.goto("/matches/30001");
  await expect(winChance(page)).toContainText("50%, toss-up");
  await expect(
    winChance(page).getByText("Estimate", { exact: true }),
  ).toBeVisible();

  await page.goto("/matches/30009");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(winChance(page)).toHaveCount(0);
});

test("Upsets either way are named and explained under the score", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  // Elo: 30%, 15%, 70%, 85% and 85%.
  await recordRated(fakeEa, triggerPoll, [
    { gap: -150, build: win({ matchId: "30101" }) },
    { gap: -300, build: win({ matchId: "30102" }) },
    { gap: 150, build: draw({ matchId: "30103" }) },
    { gap: 300, build: loss({ matchId: "30104" }) },
    { gap: 300, build: win({ matchId: "30105" }) },
  ]);

  const cases = [
    {
      id: "30101",
      chance: "30%",
      label: "Upset win",
      reason: "A win from a win chance under 35%.",
    },
    {
      id: "30102",
      chance: "15%",
      label: "Big upset win",
      reason: "A win from a win chance under 20%.",
    },
    {
      id: "30103",
      chance: "70%",
      label: "Should have won",
      reason: "No win from a win chance over 65%.",
    },
    {
      id: "30104",
      chance: "85%",
      label: "Should really have won",
      reason: "No win from a win chance over 80%.",
    },
  ];
  for (const { id, chance, label, reason } of cases) {
    await page.goto(`/matches/${id}`);
    await expect(winChance(page)).toContainText(chance);
    await expect(fact(page, label)).toHaveText(reason);
  }

  // Favourites who won: nothing to explain.
  await page.goto("/matches/30105");
  await expect(winChance(page)).toContainText("85%");
  await expect(page.getByRole("main")).not.toContainText(/upset|should/i);
});

test("the Match page bills us favourites, a toss-up or underdogs", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  // Elo: 85%, 50% and 15%.
  await recordRated(fakeEa, triggerPoll, [
    { gap: 300, build: win({ matchId: "30151" }) },
    { gap: 0, build: draw({ matchId: "30152" }) },
    { gap: -300, build: loss({ matchId: "30153" }) },
  ]);

  for (const [id, words] of [
    ["30151", "85%, favourites"],
    ["30152", "50%, toss-up"],
    ["30153", "15%, underdogs"],
  ]) {
    await page.goto(`/matches/${id}`);
    await expect(winChance(page)).toContainText(words);
  }
});

test("the Win chance comes from the ratings before kick-off, not the ones the result moved", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  const [ours] = JSON.parse(
    readFileSync(path.join(FIXTURES_DIR, "clubs-overallStats.json"), "utf8"),
  );
  const played = Number(ours.gamesPlayed);
  const opponent = { clubId: "980500", name: "Level Rivals" };
  await triggerPoll();

  // Level at kick-off, 1632 each. The Win moves us up 50 and, we take it,
  // them down 50: read afterwards the gap looks like 100 in our favour.
  await fakeEa.setPayload("clubs/overallStats", [
    {
      ...ours,
      gamesPlayed: String(played + 1),
      skillRating: String(OUR_RATING + 50),
    },
  ]);
  await fakeEa.setPayload(
    "clubs/overallStats",
    [{ clubId: opponent.clubId, skillRating: String(OUR_RATING - 50) }],
    OPPONENT_RATINGS_VARIANT,
  );
  await fakeEa.addMatch(against(opponent, win({ matchId: "30201" })));
  await triggerPoll();

  await page.goto("/matches/30201");
  await expect(winChance(page)).toContainText("50%, toss-up");
});

test("20 or more rated Matches fit a curve where a bigger gap gives a bigger chance", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  /** `count` Matches at a gap, the first `wins` of them Wins. */
  const at = (gap: number, count: number, wins: number, id?: string) =>
    Array.from(
      { length: count },
      (_, i): RatedMatch => ({
        gap,
        build:
          i < wins ? win({ matchId: i === 0 && id ? id : undefined }) : loss(),
      }),
    );
  await recordRated(fakeEa, triggerPoll, [
    ...at(-300, 6, 1, "30201"),
    ...at(-100, 6, 2),
    ...at(100, 6, 4),
    ...at(300, 6, 5, "30202"),
  ]);

  const low = await matchChance(page, "30201");
  await expect(
    winChance(page).getByText("Estimate", { exact: true }),
  ).toHaveCount(0);
  const high = await matchChance(page, "30202");
  expect(high).toBeGreaterThan(low);
});

test("what was expected before kick-off fits the screen without horizontal page scroll", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  await recordRated(fakeEa, triggerPoll, [
    { gap: -300, build: win({ matchId: "30301" }) },
    { gap: 120, build: loss() },
    { gap: 40, build: draw() },
  ]);

  await page.goto("/matches/30301");
  await expect(winChance(page)).toBeVisible();
  const fits = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth,
  );
  expect(fits).toBe(true);
});
