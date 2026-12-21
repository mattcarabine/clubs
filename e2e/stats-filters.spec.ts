// page.evaluate callbacks run in the browser, so they need DOM types.
/// <reference lib="dom" />
import type { Page } from "@playwright/test";

import { choosePreset, dateTrigger } from "./support/date-picker.ts";
import { dnf, draw, loss, win } from "./support/match-builders.ts";
import { expect, test } from "./support/test.ts";

// CLUBS-6: the FilterBar rewrites the URL and the page's totals follow it.
// Runs against /test/stats, the test-only page that mounts the FilterBar.

const DAY_MS = 24 * 60 * 60 * 1000;

test.beforeEach(async ({ fakeEa }) => {
  // Only the Matches each test adds, so totals are exact whatever today's date.
  await fakeEa.setPayload("clubs/matches", [], "leagueMatch");
});

/** The value shown on the record tile with this label. */
function tile(page: Page, label: string) {
  return page
    .getByRole("region", { name: "Record" })
    .locator("div")
    .filter({ has: page.getByText(label, { exact: true }) })
    .locator("dd")
    .first();
}

async function expectRecord(
  page: Page,
  record: {
    played: string;
    wdl: string;
    goals: string;
    points: string;
    dnf: string;
  },
) {
  await expect(tile(page, "Played")).toHaveText(record.played);
  await expect(tile(page, "W-D-L")).toHaveText(record.wdl);
  await expect(tile(page, "Goals")).toHaveText(record.goals);
  await expect(tile(page, "Points")).toHaveText(record.points);
  await expect(tile(page, "Rage quits")).toHaveText(record.dnf);
}

function filterButton(page: Page, name: string) {
  return page
    .getByRole("region", { name: "Stats filters" })
    .getByRole("button", { name, exact: true });
}

async function expectPressed(page: Page, name: string, pressed: boolean) {
  await expect(filterButton(page, name)).toHaveAttribute(
    "aria-pressed",
    String(pressed),
  );
}

function searchParam(page: Page, key: string) {
  return new URL(page.url()).searchParams.get(key);
}

test("toggling filters updates the URL and the totals", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  for (const match of [
    win(),
    win(),
    loss(),
    dnf(),
    win({ matchType: "playoffMatch", goalsFor: 2, goalsAgainst: 1 }),
    draw({ playedAt: new Date(Date.now() - 40 * DAY_MS) }),
  ]) {
    await fakeEa.addMatch(match);
  }
  await triggerPoll();

  await page.goto("/test/stats");

  // Defaults: Competitive Matches, all dates. Rage quits always count
  // (CLUBS-91), so there is no control for them.
  await expectPressed(page, "League", true);
  await expectPressed(page, "Playoff", true);
  await expect(filterButton(page, "Include rage quits")).toHaveCount(0);
  await expect(dateTrigger(page)).toHaveText("All dates");
  const everything = {
    played: "6",
    wdl: "4-1-1",
    goals: "14-8",
    points: "13",
    dnf: "1",
  };
  await expectRecord(page, everything);
  // The rage quit is counted and flagged.
  await expect(
    page
      .getByRole("region", { name: "Matches" })
      .getByText("They rage quit", { exact: true }),
  ).toHaveCount(1);

  await filterButton(page, "Playoff").click();
  await expect.poll(() => searchParam(page, "types")).toBe("league");
  await expectRecord(page, {
    played: "5",
    wdl: "3-1-1",
    goals: "12-7",
    points: "10",
    dnf: "1",
  });

  await choosePreset(page, "Last 30 days");
  await expect.poll(() => searchParam(page, "range")).toBe("30d");
  await expectRecord(page, {
    played: "4",
    wdl: "3-0-1",
    goals: "10-5",
    points: "9",
    dnf: "1",
  });

  // Back to the defaults: the filter leaves the URL entirely.
  await filterButton(page, "Playoff").click();
  await choosePreset(page, "All dates");
  await expect.poll(() => new URL(page.url()).search).toBe("");
  await expectRecord(page, everything);
});

test("a filtered URL restores the filter on load", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  await fakeEa.addMatch(win());
  await fakeEa.addMatch(dnf({ ourWin: false, matchType: "playoffMatch" }));
  await fakeEa.addMatch(
    draw({ matchType: "playoffMatch", goalsFor: 1, goalsAgainst: 1 }),
  );
  await triggerPoll();

  // An old link's `dnf=0` is ignored: the rage quit counts.
  await page.goto("/test/stats?types=playoff&dnf=0");

  await expectPressed(page, "Playoff", true);
  await expectPressed(page, "League", false);
  await expectRecord(page, {
    played: "2",
    wdl: "0-1-1",
    goals: "1-4",
    points: "1",
    dnf: "1",
  });
  // The only selected Match Type cannot be turned off.
  await expect(filterButton(page, "Playoff")).toBeDisabled();
});

test("on a phone the FilterBar is one scrolling row, not a screenful", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/test/stats");
  const bar = page.getByRole("region", { name: "Stats filters" });
  await expect(filterButton(page, "League")).toBeVisible();
  const box = await bar.boundingBox();
  // One row of legends and chips, about 80px; wrapped it was over 300px.
  expect(box?.height).toBeLessThan(120);
  // The rest of the chips are reachable by scrolling the bar itself.
  await choosePreset(page, "Last 30 days");
  await expect.poll(() => searchParam(page, "range")).toBe("30d");
});

test("the FilterBar fits a 375px phone without horizontal page scroll", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/test/stats");
  await expect(filterButton(page, "League")).toBeVisible();
  const fits = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth,
  );
  expect(fits).toBe(true);
});

// CLUBS-108: neither filter exists any more.
for (const query of ["campaign=current", "season=1"]) {
  test(`an old ?${query} link shows every Match, and changing a filter drops it`, async ({
    page,
    fakeEa,
    triggerPoll,
  }) => {
    await fakeEa.addMatch(win());
    await fakeEa.addMatch(win({ matchType: "playoffMatch" }));
    await triggerPoll();

    await page.goto(`/test/stats?${query}`);
    await expect(tile(page, "Played")).toHaveText("2");
    await expectPressed(page, "League", true);
    await expectPressed(page, "Playoff", true);
    const filters = page.getByRole("region", { name: "Stats filters" });
    await expect(filters).not.toContainText(/season|campaign/i);

    await filterButton(page, "Playoff").click();
    await expect.poll(() => new URL(page.url()).search).toBe("?types=league");
    await expect(tile(page, "Played")).toHaveText("1");
  });
}
