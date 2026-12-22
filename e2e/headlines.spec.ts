// page.evaluate callbacks run in the browser, so they need DOM types.
/// <reference lib="dom" />
import type { Page } from "@playwright/test";

import { matchList } from "./support/match-list.ts";
import { expect, test } from "./support/test.ts";
import { SESSION_CLOCK, serveSession } from "./support/writeups.ts";

/** CLUBS-22's moment format, e.g. "Sat 17 Oct, 22:49". */
const MOMENT = /^\w{3} \d{1,2} \w{3}( \d{4})?, \d{2}:\d{2}$/;

test.use({ pollAt: SESSION_CLOCK });

// CLUBS-43: a tabloid headline per Match, written with the Session's recap.

test.beforeEach(async ({ fakeEa }) => {
  // Only the Matches each test adds.
  await fakeEa.setPayload("clubs/matches", [], "leagueMatch");
});

async function expectNoHorizontalScroll(page: Page) {
  const fits = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth,
  );
  expect(fits).toBe(true);
}

function ogDescription(page: Page) {
  return page
    .locator('meta[property="og:description"]')
    .getAttribute("content");
}

test("every Match in an ended Session gets a headline: on the Matches page, the Match page and the link preview", async ({
  page,
  fakeEa,
  fakeAnthropic,
  triggerPoll,
}) => {
  const ids = await serveSession(fakeEa, {
    idPrefix: "93530000000000",
    startedMinutesAgo: 120,
    results: ["W", "L"],
  });
  const headlines = [
    "Kabeeble fires Bloo Bloo to glory",
    "Bloo Bloo collapse in late horror show",
  ];
  await fakeAnthropic.reply({
    recap: "A split night.",
    matchReports: ids.map((matchId, i) => ({
      matchId,
      report: "Report.",
      headline: headlines[i],
    })),
    stateOfTheClub: "Fine.",
  });
  await triggerPoll();

  await page.goto("/");
  for (const [i, matchId] of ids.entries()) {
    const row = matchList(page).locator(`a[href="/matches/${matchId}"]`);
    await expect(row).toContainText(headlines[i]);
  }

  for (const [i, matchId] of ids.entries()) {
    await page.goto(`/matches/${matchId}`);
    await expect(
      page.getByRole("region", { name: "Score" }).getByText(headlines[i]),
    ).toBeVisible();
    expect(await ogDescription(page)).toMatch(
      new RegExp(`^${headlines[i]} · `),
    );
  }
});

test("without a headline the score line shows on its own", async ({
  page,
  fakeEa,
  fakeAnthropic,
  triggerPoll,
}) => {
  // Still within 45 minutes of its last kick-off, so nothing is written yet.
  const [matchId] = await serveSession(fakeEa, {
    idPrefix: "93531000000000",
    startedMinutesAgo: 10,
    results: ["W"],
  });
  await triggerPoll();
  expect(await fakeAnthropic.requests()).toHaveLength(0);

  await page.goto("/");
  const row = matchList(page).locator(`a[href="/matches/${matchId}"]`);
  // The score, the result, the Opponent and the time, with nothing between.
  await expect(row).toHaveText(/^\d–\dWon.+\d{2}:\d{2}$/);

  await page.goto(`/matches/${matchId}`);
  await expect(
    page.getByRole("region", { name: "Score" }).getByRole("paragraph"),
  ).toHaveText([/^\d–\dWon$/, MOMENT]);
  expect(await ogDescription(page)).toMatch(/^League · /);
});

test("at 375px a long headline shows whole, and the page never scrolls sideways", async ({
  page,
  fakeEa,
  fakeAnthropic,
  triggerPoll,
}) => {
  await page.setViewportSize({ width: 375, height: 800 });
  const [matchId] = await serveSession(fakeEa, {
    idPrefix: "93532000000000",
    startedMinutesAgo: 120,
    results: ["D"],
  });
  // 80 characters, the most a headline may be.
  const long =
    "Bloo Bloo and Kebab Over6pack share the spoils in a madcap, end-to-end thriller!";
  expect(long).toHaveLength(80);
  await fakeAnthropic.reply({
    recap: "A draw.",
    matchReports: [{ matchId, report: "Level.", headline: long }],
    stateOfTheClub: "Fine.",
  });
  await triggerPoll();

  await page.goto("/");
  const headline = page
    .locator(`a[href="/matches/${matchId}"]`)
    .getByText(long);
  await expect(headline).toBeVisible();
  const cut = await headline.evaluate((el) => el.scrollWidth > el.clientWidth);
  expect(cut).toBe(false);
  await expectNoHorizontalScroll(page);

  await page.goto(`/matches/${matchId}`);
  await expect(page.getByText(long)).toBeVisible();
  await expectNoHorizontalScroll(page);
});
