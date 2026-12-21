// page.evaluate callbacks run in the browser, so they need DOM types.
/// <reference lib="dom" />
import type { Page } from "@playwright/test";

import { PROFILE_TABS } from "../app/routes/player-profile/tabs.ts";
import type { AddMatchBody } from "./fake-ea/control.ts";
import { loss, OUR_CLUB_ID, win } from "./support/match-builders.ts";
import { membersPayload } from "./support/members.ts";
import { profilePath, totalsLine } from "./support/profile.ts";
import { expect, test } from "./support/test.ts";

// CLUBS-10: the Squad Member profile at /players/:playerId.

/** Kabeeble: in every recorded Match and in both member Snapshot fixtures. */
const PLAYER_ID = "256171605";

/** Sets Kabeeble's rating in a built Match, as EA sends it ("7.50"). */
function rated(fake: AddMatchBody, rating: number): AddMatchBody {
  fake.match.players[OUR_CLUB_ID][PLAYER_ID].rating = rating.toFixed(2);
  return fake;
}

function section(page: Page, name: string) {
  return page.getByRole("region", { name, exact: true });
}

function profileTabs(page: Page) {
  return page.getByRole("navigation", { name: "Kabeeble's profile" });
}

test.beforeEach(async ({ fakeEa }) => {
  // Only the Matches each test adds, so every count is exact.
  for (const variant of ["leagueMatch", "playoffMatch", "friendlyMatch"]) {
    await fakeEa.setPayload("clubs/matches", [], variant);
  }
});

test("the rating chart plots every Appearance with a 5-match rolling average", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  const ratings = [6, 7, 8, 9, 7.5, 8.5];
  for (const rating of ratings) await fakeEa.addMatch(rated(win(), rating));
  await triggerPoll();

  await page.goto(profilePath(PLAYER_ID, "matches"));
  await expect(
    page.getByRole("heading", { level: 1, name: "Kabeeble" }),
  ).toBeVisible();
  await expect(page.getByText(/Tracked since /)).toBeVisible();

  const chart = page.getByRole("table", { name: "Match rating" });
  const points = chart.locator("tbody tr");
  await expect(points).toHaveCount(6);
  // Columns: point, Match rating, 5-match average.
  await expect(points.last().locator("td")).toHaveText(["8.5", "8.0"]);
  await expect(points.first().locator("td")).toHaveText(["6.0", "6.0"]);

  // Goals and assists, and pass %, chart the same 6 Appearances.
  for (const [tab, name] of [
    ["attacking", "Goals and assists"],
    ["passing", "Pass completion"],
  ] as const) {
    await page.goto(profilePath(PLAYER_ID, tab));
    await expect(
      page.getByRole("table", { name }).locator("tbody tr"),
    ).toHaveCount(6);
  }
});

test("the EA totals block shows EA's career games apart from tracked Appearances", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  await fakeEa.setPayload(
    "members/career/stats",
    membersPayload("members/career/stats", {
      Kabeeble: { gamesPlayed: "80" },
    }),
  );
  await fakeEa.addMatch(win());
  await fakeEa.addMatch(loss());
  await triggerPoll();

  await page.goto(profilePath(PLAYER_ID, "ea"));
  const eaTotals = section(page, "EA totals");
  await expect(
    section(page, "Career (EA)")
      .getByRole("definition")
      .filter({ hasText: /^80$/ }),
  ).toBeVisible();
  await expect(eaTotals.getByText("2 matches")).toBeVisible();
  await expect(totalsLine(page)).toHaveText(/^2 matches, /);
});

test("build progression lists each overall with its date", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  await fakeEa.addMatch(win());
  await fakeEa.setPayload(
    "members/stats",
    membersPayload("members/stats", { Kabeeble: { proOverall: "78" } }),
  );
  await triggerPoll();
  await fakeEa.setPayload(
    "members/stats",
    membersPayload("members/stats", { Kabeeble: { proOverall: "80" } }),
  );
  await triggerPoll();

  await page.goto(profilePath(PLAYER_ID, "ea"));
  // Today in Europe/London, as the page writes a day this year: "Sat 17 Oct".
  const today = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    weekday: "short",
    day: "numeric",
    month: "short",
  })
    .format(new Date())
    .replace(",", "");
  const entries = section(page, "Build progression").getByRole("listitem");
  await expect(entries).toHaveCount(2);
  // Newest first.
  await expect(entries.nth(0)).toContainText("Overall 80");
  await expect(entries.nth(0)).toContainText("+2");
  await expect(entries.nth(0)).toContainText(today);
  await expect(entries.nth(1)).toContainText("Overall 78");
  await expect(entries.nth(1)).toContainText(today);
  await expect(section(page, "Build progression")).toContainText(
    /^.*Now 80 overall/,
  );
});

test("an unknown player ID is a 404 with a way back to the Squad", async ({
  page,
}) => {
  const response = await page.goto("/players/999999999");
  expect(response?.status()).toBe(404);
  await expect(page).toHaveTitle("A Bloo Bloo — Squad member not found");
  await expect(page.getByText("Squad member not found")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Squad" }).last(),
  ).toHaveAttribute("href", "/squad");
});

test("the build says a position, not EA's unnamed play style code", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  await fakeEa.addMatch(win());
  await triggerPoll();

  await page.goto(profilePath(PLAYER_ID, "ea"));
  await expect(section(page, "Build progression")).toContainText(
    /Now \d+ overall, playing [A-Z]+\./,
  );
  await expect(page.getByText(/Style \d/)).toHaveCount(0);
});

test("best Matches link to their Match pages, best rating first", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  const ratings = [6.1, 9.4, 7.2, 8.8, 5.5, 7.9, 6.6];
  const matches = ratings.map((rating) => rated(win(), rating));
  for (const match of matches) await fakeEa.addMatch(match);
  await triggerPoll();

  await page.goto(profilePath(PLAYER_ID, "matches"));
  const best = section(page, "Best matches").getByRole("link");
  await expect(best).toHaveCount(5);
  await expect(best.first()).toContainText("9.4");
  await expect(best.first()).toHaveAttribute(
    "href",
    `/matches/${matches[1].match.matchId}`,
  );
  await expect(best.last()).toContainText("6.6");
});

test("every tab fits a 375px phone without horizontal page scroll", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  for (const rating of [7.1, 8.2, 6.9]) {
    await fakeEa.addMatch(rated(win(), rating));
  }
  await triggerPoll();

  await page.setViewportSize({ width: 375, height: 800 });
  for (const { id, label } of PROFILE_TABS) {
    await page.goto(profilePath(PLAYER_ID, id));
    const tab = profileTabs(page).getByRole("link", { name: label });
    await expect(tab).toHaveAttribute("aria-current", "page");
    // The row of tabs scrolls to the one that is open.
    await expect(tab).toBeInViewport({ ratio: 0.95 });
    const fits = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
    expect(fits, label).toBe(true);
  }
});

// CLUBS-115: an overview first, and everything else behind tabs.
test("a profile opens on an overview, with the rest behind tabs", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  for (const rating of [6, 7, 9.5]) {
    await fakeEa.addMatch(rated(win(), rating));
  }
  await triggerPoll();

  await page.goto(profilePath(PLAYER_ID));
  await expect(totalsLine(page)).toHaveText(
    /^3 matches, \d+ goals?, \d+ assists?, \d+ times? man of the match$/,
  );
  await expect(profileTabs(page).getByRole("link")).toHaveText(
    PROFILE_TABS.map(({ label }) => label),
  );
  await expect(
    page.getByRole("main").getByRole("heading", { level: 2 }),
  ).toHaveText([
    "What they add",
    "What they give away",
    "When we win",
    "Last 3 matches",
  ]);
  // Three of each to start with, and the rest a click away.
  const adds = section(page, "What they add");
  await expect(adds.locator("[data-versus]:visible")).toHaveCount(3);
  await adds.getByText("More of what they add").click();
  await expect(adds.locator("[data-versus]:visible")).toHaveCount(8);

  // Their usual is 7.5: green only for the match at or above it.
  const latest = section(page, "Latest matches");
  await expect(latest).toContainText("Green is 7.5 or better, their usual");
  const columns = latest.locator("ol").getByRole("link");
  await expect(columns).toHaveText([/6\.0$/, /7\.0$/, /9\.5$/]);
  expect(
    await latest
      .locator("[data-usual]")
      .evaluateAll((bars) => bars.map((b) => b.getAttribute("data-usual"))),
  ).toEqual(["missed", "missed", "met"]);

  await latest.getByRole("link", { name: /^More on their 3 matches/ }).click();
  await expect(page).toHaveURL(profilePath(PLAYER_ID, "matches"));
  await expect(section(page, "Best matches")).toBeVisible();
});

test("each tab has its own address, and keeps the job and the filters", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  await fakeEa.addMatch(win());
  await triggerPoll();

  await page.goto(profilePath(PLAYER_ID, "overview", "types=league&range=30d"));
  await profileTabs(page).getByRole("link", { name: "Passing" }).click();
  await expect(page).toHaveURL(
    profilePath(PLAYER_ID, "passing", "types=league&range=30d"),
  );
  await expect(section(page, "Passing")).toBeVisible();
  await expect(section(page, "What they add")).toHaveCount(0);

  // A filter changed on a tab stays on it.
  const filters = section(page, "Stats filters");
  await filters.getByRole("button", { name: "Playoff" }).click();
  await expect(page).toHaveURL(profilePath(PLAYER_ID, "passing", "range=30d"));

  await page.goBack();
  await page.goBack();
  await expect(section(page, "What they add")).toBeVisible();

  // An address with a tab we don't have opens the overview.
  await page.goto(`/players/${PLAYER_ID}?tab=nope`);
  await expect(section(page, "What they add")).toBeVisible();
});

test("a tab says so when the filters leave no matches", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  await fakeEa.addMatch(win());
  await triggerPoll();
  for (const tab of [
    "overview",
    "attacking",
    "passing",
    "defending",
    "matches",
  ] as const) {
    await page.goto(profilePath(PLAYER_ID, tab, "types=playoff"));
    await expect(
      page.getByText("No matches in these filters"),
      tab,
    ).toBeVisible();
  }
  // EA's totals and the coaching notes ignore the filters.
  await page.goto(profilePath(PLAYER_ID, "ea", "types=playoff"));
  await expect(section(page, "Career (EA)")).toBeVisible();
  await page.goto(profilePath(PLAYER_ID, "coaching"));
  await expect(page.getByText("No coaching notes yet")).toBeVisible();
});
