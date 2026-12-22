// page.evaluate callbacks run in the browser, so they need DOM types.
/// <reference lib="dom" />
import type { Locator, Page } from "@playwright/test";

import type { fakeEa as FakeEa } from "./support/fake-ea.ts";
import { KAB, LOL, serveMatch } from "./support/milestones.ts";
import { expect, test } from "./support/test.ts";

// CLUBS-51: the Milestones page. Club leaders up top, then Milestones grouped
// by Session and by Match, filtered by type and by Squad Member.

const DAY_MINUTES = 24 * 60;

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

/**
 * An older Session of six 2-1 Wins (a record 6 Wins in a Session), then a
 * 6-0 tonight with a Kabeeble hat-trick and four goal involvements for
 * Loltown95: four Milestones from one Match. Returns the Match IDs.
 */
async function serveTwoSessions(fakeEa: typeof FakeEa) {
  const older: string[] = [];
  for (let i = 0; i < 6; i++) {
    older.push(
      await serveMatch(
        fakeEa,
        `93710000000000${i}`,
        2 * DAY_MINUTES - i * 20,
        [{ player: KAB }, { player: LOL }],
        { goalsFor: 2, goalsAgainst: 1 },
      ),
    );
  }
  const tonight = await serveMatch(
    fakeEa,
    "937100000000009",
    20,
    [
      { player: KAB, goals: 3 },
      { player: LOL, goals: 1, assists: 3 },
    ],
    { goalsFor: 6, goalsAgainst: 0 },
  );
  return { older, tonight };
}

/** The feed's Session sections, newest first (the whole feed is a region too). */
function sessions(page: Page): Locator {
  return page.getByRole("main").getByRole("region", { name: /^Session, / });
}

/** Each Milestone, a list item inside its Match's. */
function milestones(scope: Locator): Locator {
  return scope.getByRole("listitem").getByRole("listitem");
}

function feed(page: Page): Locator {
  return milestones(sessions(page));
}

/** One stat's row in a leader table, without the runners-up phones hide. */
function leaderRow(page: Page, table: string, stat: string): Locator {
  return page
    .getByRole("table", { name: table })
    .locator("tr")
    .filter({ has: page.locator("th", { hasText: new RegExp(`^${stat}$`) }) });
}

const TONIGHT = [
  "Kabeeble: Hat-trick",
  "Loltown95: 4 goal involvements",
  "A Bloo Bloo: Record win, by 6 goals",
  "A Bloo Bloo: Record 6 goals in a match",
];

test("the club leaders name the leader and the next two in each stat, linking to profiles", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  // Perfect ratings come from recorded Matches: two for Loltown95, one for Kabeeble.
  await serveMatch(fakeEa, "937000000000001", 60, [
    { player: KAB, rating: 10 },
    { player: LOL, rating: 10 },
  ]);
  await serveMatch(fakeEa, "937000000000002", 30, [
    { player: KAB, rating: 8.2 },
    { player: LOL, rating: 10 },
  ]);
  await triggerPoll();

  await page.goto("/milestones");
  const board = (stat: string) => leaderRow(page, "Club leaders", stat);

  // EA's career totals in fixtures/ea/members-career-stats.json, for the
  // Squad Members with recorded Appearances.
  await expect(board("Goals")).toContainText("98");
  await expect(board("Goals").getByRole("link").first()).toHaveAttribute(
    "href",
    `/players/${KAB.id}`,
  );
  await expect(board("Goals").getByRole("link").first()).toContainText(
    "Kabeeble",
  );
  // Hidden on phones, where only the leader shows.
  await expect(board("Goals")).toHaveText("GoalsKabeeble98Loltown9586");
  await expect(board("Assists").getByRole("link").first()).toContainText(
    "Loltown95",
  );
  await expect(board("Average rating")).toContainText("7.9");
  await expect(board("Average rating").getByRole("link").first()).toContainText(
    "Loltown95",
  );
  await expect(
    board("Man of the match").getByRole("link").first(),
  ).toContainText("Loltown95");
  // A tie goes by name: Kabeeble and Loltown95 both have 112.
  await expect(board("Matches played").getByRole("link").first()).toContainText(
    "Kabeeble",
  );
  await expect(
    board("Perfect ratings").getByRole("link").first(),
  ).toContainText("Loltown95");
  await expect(board("Perfect ratings")).toHaveText(
    "Perfect ratingsLoltown952Kabeeble1",
  );
  await expectNoHorizontalScroll(page);
});

test("graft and discipline lead with tackles, passes, shots and red cards from recorded Matches", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  const graft = (
    tackles: number,
    passes: number,
    shots: number,
    reds: number,
  ) => ({
    tacklesmade: String(tackles),
    passesmade: String(passes),
    shots: String(shots),
    redcards: String(reds),
  });
  await serveMatch(fakeEa, "937200000000001", 60, [
    { player: KAB, stats: graft(2, 30, 6, 1) },
    { player: LOL, stats: graft(9, 50, 1, 0) },
  ]);
  await serveMatch(fakeEa, "937200000000002", 30, [
    { player: KAB, stats: graft(1, 20, 5, 1) },
    { player: LOL, stats: graft(8, 45, 2, 0) },
  ]);
  await triggerPoll();

  await page.goto("/milestones");
  const board = (stat: string) => leaderRow(page, "Graft and discipline", stat);
  await expect(board("Tackles")).toHaveText("TacklesLoltown9517Kabeeble3");
  await expect(board("Passes")).toHaveText("PassesLoltown9595Kabeeble50");
  await expect(board("Shots")).toHaveText("ShotsKabeeble11Loltown953");
  // Nobody with no red cards is on that board.
  await expect(board("Red cards")).toHaveText("Red cardsKabeeble2");
});

test("graft and discipline count interceptions, dribbles and yellow cards from each Match's detail", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  const detail = (events: string, reds = 0) => ({
    match_event_aggregate_0: events,
    redcards: String(reds),
  });
  await serveMatch(fakeEa, "937300000000001", 60, [
    // Booked once, however often EA counts it.
    { player: KAB, stats: detail("6:4,174:1,95:1,213:1") },
    { player: LOL, stats: detail("6:1,174:5") },
  ]);
  await serveMatch(fakeEa, "937300000000002", 30, [
    // Sent off without a straight red: two yellows.
    { player: KAB, stats: detail("6:2,174:2", 1) },
    // A straight red is no yellow.
    { player: LOL, stats: detail("6:2,174:3,96:1", 1) },
  ]);
  await triggerPoll();

  await page.goto("/milestones");
  const board = (stat: string) => leaderRow(page, "Graft and discipline", stat);
  await expect(board("Interceptions")).toHaveText(
    "InterceptionsKabeeble6Loltown953",
  );
  await expect(board("Dribbles")).toHaveText("DribblesLoltown958Kabeeble3");
  await expect(board("Yellow cards")).toHaveText("Yellow cardsKabeeble3");
  await expectNoHorizontalScroll(page);
});

test("with nothing recorded, there are no leaders and the empty state says what will fill the page", async ({
  page,
}) => {
  await page.goto("/milestones");
  await expect(page.getByRole("region", { name: "Club leaders" })).toHaveCount(
    0,
  );
  await expect(
    page.getByRole("region", { name: "Graft and discipline" }),
  ).toHaveCount(0);
  await expect(page.getByRole("main")).toContainText("No milestones yet");
});

test("Milestones are grouped by Session, newest first, then by Match, with each Match once", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  const { older, tonight } = await serveTwoSessions(fakeEa);
  await triggerPoll();

  await page.goto("/milestones");
  await expect(sessions(page)).toHaveCount(2);
  const [newest, oldest] = [sessions(page).nth(0), sessions(page).nth(1)];

  await expect(milestones(newest)).toHaveCount(4);
  for (const title of TONIGHT) {
    await expect(newest.getByText(title, { exact: true })).toBeVisible();
  }
  // One row for the Match, not one per Milestone.
  const matchLinks = newest.locator('a[href^="/matches/"]');
  await expect(matchLinks).toHaveCount(1);
  await expect(matchLinks).toHaveAttribute("href", `/matches/${tonight}`);
  await expect(
    newest.getByRole("link", { name: "More about this session" }),
  ).toHaveAttribute("href", `/sessions/${tonight}`);
  await expect(
    newest.getByRole("link", { name: "Kabeeble", exact: true }),
  ).toHaveAttribute("href", `/players/${KAB.id}`);

  await expect(milestones(oldest)).toHaveText([
    /A Bloo Bloo: Record 6 wins in a session/,
  ]);
  await expect(
    oldest.getByRole("link", { name: "More about this session" }),
  ).toHaveAttribute("href", `/sessions/${older[0]}`);
});

test("the type and Squad Member filters narrow the feed and combine", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  await serveTwoSessions(fakeEa);
  await triggerPoll();
  await page.goto("/milestones");
  const types = page.getByRole("navigation", { name: "Type" });
  const whose = page.getByRole("navigation", { name: "Who" });

  await types.getByRole("link", { name: "Records" }).click();
  await expect(page).toHaveURL(/\?type=record$/);
  await expect(feed(page)).toHaveCount(3);
  await expect(feed(page)).toHaveText([
    /Record/,
    /Record/,
    /Record 6 wins in a session/,
  ]);

  await types.getByRole("link", { name: "Feats" }).click();
  await expect(feed(page)).toHaveCount(2);
  await whose.getByRole("link", { name: "Kabeeble" }).click();
  await expect(page).toHaveURL(new RegExp(`type=feat&who=${KAB.id}`));
  await expect(feed(page)).toHaveText([/Kabeeble: Hat-trick/]);
  await expect(types.getByRole("link", { name: "Feats" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  // Kabeeble has no landmarks: the empty state says the filter is why.
  await types.getByRole("link", { name: "Landmarks" }).click();
  await expect(feed(page)).toHaveCount(0);
  await expect(page.getByRole("main")).toContainText("No milestones match");

  await types.getByRole("link", { name: "All" }).click();
  await expect(page).toHaveURL(new RegExp(`\\?who=${KAB.id}$`));
  await expect(feed(page)).toHaveText([/Kabeeble: Hat-trick/]);

  // An unknown type falls back to every kind.
  await page.goto("/milestones?type=nonsense");
  await expect(feed(page)).toHaveCount(5);
  await expect(types.getByRole("link", { name: "All" })).toHaveAttribute(
    "aria-current",
    "page",
  );
});

test("Streaks have their own type, one per run", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  // CLUBS-63: Kabeeble scores in three Matches in a row.
  for (const [i, minutesAgo] of [60, 40, 20].entries()) {
    await serveMatch(fakeEa, `93720000000000${i}`, minutesAgo, [
      { player: KAB, goals: 1 },
      { player: LOL },
    ]);
  }
  await triggerPoll();
  await page.goto("/milestones");
  const types = page.getByRole("navigation", { name: "Type" });

  await types.getByRole("link", { name: "Streaks" }).click();
  await expect(page).toHaveURL(/\?type=streak$/);
  await expect(feed(page)).toHaveText([/Kabeeble: Scored in 3 in a row/]);

  await types.getByRole("link", { name: "Records" }).click();
  await expect(feed(page)).toHaveCount(0);
});

test("a long history is paged, keeping the filters", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  // Two hat-tricks a Match over 16 Matches: 32 feats, 30 to a page. EA lists
  // at most 10 Matches, so they arrive over two Polls.
  for (let i = 0; i < 16; i++) {
    await serveMatch(
      fakeEa,
      String(937_400_000_000_001 + i),
      (16 - i) * 20,
      [
        { player: KAB, goals: 3 },
        { player: LOL, goals: 3 },
      ],
      { goalsFor: 6, goalsAgainst: 0 },
    );
    if (i === 7) await triggerPoll();
  }
  await triggerPoll();

  await page.goto("/milestones?type=feat");
  await expect(feed(page)).toHaveCount(30);
  const pages = page.getByRole("navigation", { name: "Pages" });
  await expect(pages).toContainText("Page 1 of 2");
  await pages.getByRole("link", { name: "Older milestones" }).click();
  await expect(page).toHaveURL(/type=feat/);
  await expect(page).toHaveURL(/page=2/);
  await expect(feed(page)).toHaveCount(2);
  await expect(pages).toContainText("Page 2 of 2");
});

test.describe("on a 375px phone", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("the leader tables fit, the club records start on the first screen and the page never scrolls sideways", async ({
    page,
    fakeEa,
    triggerPoll,
  }) => {
    await serveTwoSessions(fakeEa);
    await triggerPoll();
    await page.goto("/milestones");
    await expect(
      page.getByRole("table", { name: "Club leaders" }),
    ).toBeVisible();
    // CLUBS-77 put the club records on top, which pushed the filters below
    // the first screen; the records, compact on phones, now start there.
    await expect(
      page
        .getByRole("region", { name: "Club records" })
        .getByRole("listitem")
        .first(),
    ).toBeInViewport();
    await expectNoHorizontalScroll(page);
  });
});
