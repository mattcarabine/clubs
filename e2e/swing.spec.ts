// page.evaluate callbacks run in the browser, so they need DOM types.
/// <reference lib="dom" />
import type { Page } from "@playwright/test";

import type { AddMatchBody } from "./fake-ea/control.ts";
import {
  DROPPED_OUT,
  type Lineup,
  loss,
  win,
  withLineup,
} from "./support/match-builders.ts";
import { profilePath } from "./support/profile.ts";
import { daysAgo, record } from "./support/record.ts";
import { expect, test } from "./support/test.ts";

// CLUBS-70: Swing, our Win % when a Squad Member rates above their own
// average against below it, on Analysis and the profile.

const ALPHA = { id: "900000041", name: "Alpha Decider" };
const BRAVO = { id: "900000042", name: "Bravo Padder" };

test.beforeEach(async ({ fakeEa }) => {
  for (const variant of ["leagueMatch", "playoffMatch", "friendlyMatch"]) {
    await fakeEa.setPayload("clubs/matches", [], variant);
  }
});

/**
 * Six Wins and six defeats. Alpha rates 8 in the Wins and 6 in the
 * defeats; Bravo rates 7.5 or 6.5 whatever the result. Then a Match we rage
 * quit, which must change nothing.
 */
async function recordDeciderAndPadder(
  fakeEa: { addMatch(body: AddMatchBody): Promise<void> },
  triggerPoll: () => Promise<void>,
) {
  const matches: { build: (playedAt: Date) => AddMatchBody; lineup: Lineup }[] =
    Array.from({ length: 12 }, (_, i) => i % 2 === 0).map((won, i) => ({
      build: (playedAt) => (won ? win({ playedAt }) : loss({ playedAt })),
      lineup: [
        { player: ALPHA, rating: won ? 8 : 6 },
        { player: BRAVO, rating: i < 6 ? 7.5 : 6.5 },
      ],
    }));
  matches.push({
    build: (playedAt) => loss({ playedAt }),
    lineup: [
      { player: ALPHA, rating: 3, stats: DROPPED_OUT },
      { player: BRAVO, rating: 3, stats: DROPPED_OUT },
    ],
  });
  for (const [i, { build, lineup }] of matches.entries()) {
    const playedAt = new Date(Date.now() - (matches.length - i) * 60_000);
    await fakeEa.addMatch(withLineup(build(playedAt), lineup));
    // EA lists only the latest 10 Matches, so Poll before any drop off.
    if (i % 5 === 4) await triggerPoll();
  }
  await triggerPoll();
}

function playerTable(page: Page) {
  return page.getByRole("table", {
    name: "Squad members in wins against draws and defeats",
  });
}

function playerRow(page: Page, name: string) {
  return playerTable(page)
    .locator("tbody tr")
    .filter({ has: page.getByRole("rowheader", { name }) });
}

test("Analysis leads its Squad Members table with Swing, biggest first", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  await recordDeciderAndPadder(fakeEa, triggerPoll);
  await page.goto("/analysis");

  const table = playerTable(page);
  await expect(table.getByRole("columnheader").nth(1)).toHaveText(/Swing/);
  await expect(table.getByRole("rowheader").first()).toContainText(ALPHA.name);

  // Swing, Win % above their average, Win % below it.
  const alpha = playerRow(page, ALPHA.name).getByRole("cell");
  await expect(alpha.nth(0)).toContainText("+100 pts");
  await expect(alpha.nth(0)).toContainText("Small sample");
  await expect(alpha.nth(1)).toHaveText("100%");
  await expect(alpha.nth(2)).toHaveText("0%");

  const bravo = playerRow(page, BRAVO.name).getByRole("cell");
  await expect(bravo.nth(0)).toContainText("0 pts");
  await expect(bravo.nth(1)).toHaveText("50%");
  await expect(bravo.nth(2)).toHaveText("50%");

  // On a 375px phone the page never scrolls sideways.
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(table).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("a Squad Member with too few Matches on one side has no Swing", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  // Below their average only once, in one of three defeats.
  await record(
    fakeEa,
    triggerPoll,
    [8, 8, 8, 8, 8, 8, 8, 8, 8, 6].map((rating, i) =>
      withLineup((i < 7 ? win : loss)(daysAgo(10 - i)), [
        { player: ALPHA, rating },
      ]),
    ),
  );
  await page.goto("/analysis");
  const alpha = playerRow(page, ALPHA.name).getByRole("cell");
  await expect(alpha.nth(0)).toHaveText("–");

  await page.goto(profilePath(ALPHA.id, "matches"));
  await expect(
    page.getByText(/when they play above their average/),
  ).toHaveCount(0);
});

test("the profile says the Swing in a sentence", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  await recordDeciderAndPadder(fakeEa, triggerPoll);
  await page.goto(profilePath(ALPHA.id, "matches"));
  const panel = page.getByRole("region", { name: "Wins vs draws and defeats" });
  await expect(panel).toContainText(
    "We win 100% when they play above their average and 0% when below (a swing of +100 pts).",
  );
  await expect(panel.getByText("Small sample").first()).toBeVisible();
});
