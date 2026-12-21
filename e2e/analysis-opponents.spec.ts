import type { Page } from "@playwright/test";

import type { AddMatchBody } from "./fake-ea/control.ts";
import { whyWeWin } from "./support/analysis.ts";
import {
  loss,
  win,
  withLineup,
  withOpponentHumans,
} from "./support/match-builders.ts";
import { type RatedMatch, recordRated } from "./support/ratings.ts";
import { daysAgo, record } from "./support/record.ts";
import { expect, test } from "./support/test.ts";

// CLUBS-110: Analysis's "Who we're up against", our Win % by how many humans
// the Opponent fielded (CLUBS-49) and by how strong it was (CLUBS-29).

test.beforeEach(async ({ fakeEa }) => {
  // Only the Matches each test adds, so every count is exact.
  for (const variant of ["leagueMatch", "playoffMatch", "friendlyMatch"]) {
    await fakeEa.setPayload("clubs/matches", [], variant);
  }
});

const OUR_FOUR = [1, 2, 3, 4].map((i) => ({
  player: { id: `90000004${i}`, name: `Squad Four ${i}` },
}));

let day = 60;

/** `count` Matches against `humans` Opponent humans, a day apart, the first `wins` of them Wins. */
function against(
  count: number,
  humans: number,
  wins: number,
  options: { matchType?: "playoffMatch" } = {},
): AddMatchBody[] {
  return Array.from({ length: count }, (_, i) =>
    withHumans(humans, (i < wins ? win : loss)({ ...nextDay(), ...options })),
  );
}

/** A built Match with our four and `humans` Opponent humans. */
function withHumans(humans: number, body: AddMatchBody): AddMatchBody {
  return withOpponentHumans(withLineup(body, OUR_FOUR), humans);
}

function nextDay() {
  day -= 1;
  return daysAgo(day);
}

/** `count` Matches at a rating gap (ours minus theirs), the first `wins` of them Wins. */
function rated(count: number, gap: number | null, wins: number): RatedMatch[] {
  return Array.from({ length: count }, (_, i) => ({
    gap,
    build: i < wins ? win() : loss(),
  }));
}

function section(page: Page) {
  return page.getByRole("region", { name: "Who we're up against" });
}

function bars(page: Page, chart: string) {
  return section(page).getByRole("list", { name: chart }).getByRole("listitem");
}

const HUMANS = "Win % by opponent humans";
const STRENGTH = "Win % by opponent strength";

test("one chart gives our Win % by how many humans the Opponent has, following the filters", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  await record(fakeEa, triggerPoll, [
    ...against(3, 2, 3),
    ...against(4, 4, 2),
    ...against(3, 6, 0),
    ...against(1, 7, 1),
    ...against(3, 5, 0, { matchType: "playoffMatch" }),
  ]);

  await page.goto("/analysis");
  await expect(bars(page, HUMANS)).toHaveText([
    /^2 humans \(3\)\s*100%$/,
    /^4 humans \(4\)\s*50%$/,
    /^5 humans \(3\)\s*0%$/,
    /^6 humans \(3\)\s*0%$/,
  ]);
  await expect(section(page)).toContainText(
    "Hidden with fewer than 3 matches: 7 humans (1).",
  );

  await page.goto("/analysis?types=league");
  await expect(bars(page, HUMANS)).toHaveCount(3);
  await expect(section(page)).not.toContainText("5 humans");
});

test("one chart gives our Win % against stronger, similar and weaker Opponents, and says what it leaves out", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  await recordRated(fakeEa, triggerPoll, [
    // Opponents exactly 100 above ours count as Stronger.
    ...rated(2, -100, 0),
    ...rated(3, -250, 1),
    ...rated(2, 40, 2),
    ...rated(6, 100, 3),
    ...rated(2, null, 1),
  ]);

  await page.goto("/analysis");
  await expect(bars(page, STRENGTH)).toHaveText([
    /^Stronger \(5\)\s*20%$/,
    /^Weaker \(6\)\s*50%$/,
  ]);
  await expect(section(page)).toContainText(
    "2 matches without skill ratings from before kick-off are left out. Hidden with fewer than 3 matches: Similar (2).",
  );
});

test("it waits for a group of 3 Matches", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  await record(fakeEa, triggerPoll, [
    ...against(2, 2, 2),
    ...against(2, 3, 1),
    ...against(2, 5, 0),
  ]);

  await page.goto("/analysis");
  await expect(whyWeWin(page)).toBeVisible();
  await expect(section(page)).toHaveCount(0);

  // One group is enough, and the other chart says what it needs.
  await record(fakeEa, triggerPoll, against(1, 2, 1));
  await page.reload();
  await expect(bars(page, HUMANS)).toHaveCount(1);
  await expect(bars(page, STRENGTH)).toHaveCount(0);
  await expect(section(page)).toContainText(
    "Each group needs at least 3 matches to show.",
  );
});
