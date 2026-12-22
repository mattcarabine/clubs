// page.evaluate callbacks run in the browser, so they need DOM types.
/// <reference lib="dom" />
import type { Page } from "@playwright/test";

import type { AddMatchBody } from "./fake-ea/control.ts";
import { draw, loss, win, withLineup } from "./support/match-builders.ts";
import { leadSession, matchList } from "./support/match-list.ts";
import { expect, test } from "./support/test.ts";

// CLUBS-34: the Matches page grouped by Session, and the Session page.

const MINUTE_MS = 60_000;

const KAB = { id: "934000001", name: "Kabeeble" };
const TREV = { id: "934000002", name: "Trevor" };

/** Kabeeble scores in every Match; Trevor plays only where `withTrevor` says. */
function lineup(body: AddMatchBody, withTrevor = true): AddMatchBody {
  return withLineup(body, [
    { player: KAB, goals: 1, rating: 8 },
    ...(withTrevor ? [{ player: TREV, rating: 6.5 }] : []),
  ]);
}

/**
 * Two Sessions, the newest an hour ago: the older a Win then, 30 minutes
 * later, a Loss; after a 60-minute gap, a Win and, 30 minutes later, a Draw.
 */
const SESSIONS = {
  older: ["934000000000001", "934000000000002"],
  newer: ["934000000000003", "934000000000004"],
};

async function recordTwoSessions(
  fakeEa: { addMatch: (body: AddMatchBody) => Promise<void> },
  triggerPoll: () => Promise<unknown>,
) {
  const start = Date.now() - 3 * 60 * MINUTE_MS;
  const at = (minutes: number) => new Date(start + minutes * MINUTE_MS);
  const [a, b] = SESSIONS.older;
  const [c, d] = SESSIONS.newer;
  await fakeEa.addMatch(lineup(win({ matchId: a, playedAt: at(0) })));
  await fakeEa.addMatch(lineup(loss({ matchId: b, playedAt: at(30) }), false));
  await fakeEa.addMatch(lineup(win({ matchId: c, playedAt: at(90) })));
  await fakeEa.addMatch(lineup(draw({ matchId: d, playedAt: at(120) })));
  await triggerPoll();
}

function matchLinks(scope: ReturnType<Page["getByRole"]>) {
  return scope.locator('a[href^="/matches/"]');
}

async function expectNoHorizontalScroll(page: Page) {
  const fits = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth,
  );
  expect(fits).toBe(true);
}

test.beforeEach(async ({ fakeEa }) => {
  // Only the Matches each test adds.
  await fakeEa.setPayload("clubs/matches", [], "leagueMatch");
});

test("Matches 30 minutes apart share a Session and a 60-minute gap starts a new one", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  await recordTwoSessions(fakeEa, triggerPoll);
  await page.goto("/");

  await expect(matchList(page)).toHaveCount(2);
  const [newer, older] = [matchList(page).nth(0), matchList(page).nth(1)];

  // Newest Session first, each one's Matches in the order they were played.
  for (const [session, ids] of [
    [newer, SESSIONS.newer],
    [older, SESSIONS.older],
  ] as const) {
    await expect(matchLinks(session)).toHaveCount(2);
    for (const [i, id] of ids.entries()) {
      await expect(matchLinks(session).nth(i)).toHaveAttribute(
        "href",
        `/matches/${id}`,
      );
    }
  }

  // Each one's record in words, without what there was none of.
  await expect(newer.getByText("Won 1, drew 1", { exact: true })).toBeVisible();
  await expect(older.getByText("Won 1, lost 1", { exact: true })).toBeVisible();
  await expect(page.getByText(/dropped points/i)).toHaveCount(0);
});

test("a Session links to its page and a Match row to its Match page", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  await recordTwoSessions(fakeEa, triggerPoll);
  await page.goto("/");

  const older = matchList(page).last();
  // "Read" once its recap is written, "More" before.
  await older.getByRole("link", { name: / about this session$/ }).click();
  await expect(page).toHaveURL(new RegExp(`/sessions/${SESSIONS.older[0]}$`));
  await expect(
    page.getByRole("heading", { level: 1, name: "Won 1, lost 1" }),
  ).toBeVisible();

  await page.goBack();
  await matchLinks(matchList(page).last()).first().click();
  await expect(page).toHaveURL(new RegExp(`/matches/${SESSIONS.older[0]}$`));
});

test("a partly filtered Session says how many Matches are shown, and a fully filtered one is hidden", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  const start = Date.now() - 6 * 60 * MINUTE_MS;
  const at = (minutes: number) => new Date(start + minutes * MINUTE_MS);
  // One Session of a League Match and a Playoff, then a Playoff-only Session.
  await fakeEa.addMatch(win({ matchId: "934100000000001", playedAt: at(0) }));
  await fakeEa.addMatch(
    loss({
      matchId: "934100000000002",
      playedAt: at(30),
      matchType: "playoffMatch",
    }),
  );
  await fakeEa.addMatch(
    win({
      matchId: "934100000000003",
      playedAt: at(180),
      matchType: "playoffMatch",
    }),
  );
  await triggerPoll();

  await page.goto("/");
  await expect(matchList(page)).toHaveCount(2);
  await expect(page.getByText(/of \d+ matches shown/)).toHaveCount(0);

  await page.goto("/?types=league");
  await expect(matchList(page)).toHaveCount(1);
  const session = matchList(page).first();
  await expect(session.getByText("1 of 2 matches shown")).toBeVisible();
  await expect(matchLinks(session)).toHaveCount(1);
  // The record covers only the Matches shown.
  await expect(session.getByText("Won 1", { exact: true })).toBeVisible();
});

test("a page holds whole Sessions, never splitting one", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  // 19 single-Match Sessions an hour apart, then a 3-Match Session: page 1
  // reaches 20 Matches only by taking the whole 3-Match Session.
  const start = Date.now() - 2 * 24 * 60 * MINUTE_MS;
  const at = (minutes: number) => new Date(start + minutes * MINUTE_MS);
  const kickoffs = [
    ...Array.from({ length: 19 }, (_, i) => i * 60),
    ...[0, 20, 40].map((m) => 20 * 60 + m),
  ];
  // EA returns at most 10 Matches per Poll.
  for (const [i, minutes] of kickoffs.entries()) {
    await fakeEa.addMatch(
      win({ matchId: String(934_200_000_000_000 + i), playedAt: at(minutes) }),
    );
    if (i % 10 === 9) await triggerPoll();
  }
  await triggerPoll();

  await page.goto("/");
  // The newest Session (3 Matches) and 17 single-Match Sessions make 20.
  await expect(matchList(page)).toHaveCount(18);
  await expect(matchLinks(matchList(page))).toHaveCount(20);
  const pages = page.getByRole("navigation", { name: "Pages" });
  await expect(pages.getByText("Page 1 of 2")).toBeVisible();
  await pages.getByRole("link", { name: "Older" }).click();
  await expect(matchList(page)).toHaveCount(2);
});

test("/sessions redirects to the home page", async ({ page }) => {
  await page.goto("/sessions");
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Matches" }),
  ).toBeVisible();
});

test("the Session page shows its Matches in order, a leaderboard and its record", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  await recordTwoSessions(fakeEa, triggerPoll);
  await page.goto(`/sessions/${SESSIONS.older[0]}`);

  await expect(page.getByRole("link", { name: "All Matches" })).toBeVisible();
  // It opens on its record, in words, with the day above it.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Won 1, lost 1",
  );
  await expect(page.getByRole("main").locator("header")).toContainText(
    "Session on ",
  );

  // Oldest first, and only this Session's.
  const matches = matchLinks(page.getByRole("region", { name: "Matches" }));
  await expect(matches).toHaveCount(2);
  await expect(matches.nth(0)).toHaveAttribute(
    "href",
    `/matches/${SESSIONS.older[0]}`,
  );
  await expect(matches.nth(1)).toHaveAttribute(
    "href",
    `/matches/${SESSIONS.older[1]}`,
  );

  const table = page.getByRole("table", { name: "Who played" });
  // Header plus one row each: Kabeeble played twice and scored twice, Trevor once.
  await expect(table.getByRole("row")).toHaveCount(3);
  // Cells after the name: Played, G, A, G+A, Rating, MOTM.
  const cells = (name: string) =>
    table.getByRole("row", { name: new RegExp(`^${name}`) }).getByRole("cell");
  await expect(cells(KAB.name).nth(0)).toHaveText("2");
  await expect(cells(KAB.name).nth(1)).toHaveText("2");
  await expect(cells(KAB.name).nth(4)).toHaveText("8.0");
  await expect(cells(TREV.name).nth(0)).toHaveText("1");
  await expect(cells(TREV.name).nth(1)).toHaveText("0");
  await expect(cells(TREV.name).nth(4)).toHaveText("6.5");

  // The running points wait behind "More numbers".
  const points = page.getByRole("region", { name: "Points as it went" });
  await expect(points).toBeHidden();
  await page.getByText("More numbers from this session").click();
  await expect(points).toBeVisible();
});

test("the Session page compares the Session with the usual once there are 3 other Matches", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  await recordTwoSessions(fakeEa, triggerPoll);
  const usual = page.getByRole("region", { name: "Beside our usual" });
  // Two other Matches say too little.
  await page.goto(`/sessions/${SESSIONS.newer[0]}`);
  await expect(page.getByRole("region", { name: "Matches" })).toBeVisible();
  await expect(usual).toHaveCount(0);

  await fakeEa.addMatch(
    win({
      matchId: "934400000000001",
      playedAt: new Date(Date.now() - 24 * 60 * MINUTE_MS),
    }),
  );
  await triggerPoll();
  await page.reload();
  await page.getByText("More numbers from this session").click();
  const table = usual.getByRole("table", {
    name: "Beside our usual",
  });
  await expect(table.getByRole("row", { name: /^Goals per 90/ })).toBeVisible();
  await expect(
    table.getByRole("row", { name: /^Opponent goals per 90/ }),
  ).toBeVisible();
});

test("the home page opens on tonight's Session and a Match links to its Session", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  await recordTwoSessions(fakeEa, triggerPoll);

  await page.goto("/");
  await expect(leadSession(page)).toContainText("Tonight's session, ");
  await leadSession(page)
    .getByRole("link", { name: "More about this session" })
    .click();
  await expect(page).toHaveURL(new RegExp(`/sessions/${SESSIONS.newer[0]}$`));

  await page.goto(`/matches/${SESSIONS.older[1]}`);
  await page.getByRole("link", { name: "The rest of the session" }).click();
  await expect(page).toHaveURL(new RegExp(`/sessions/${SESSIONS.older[0]}$`));
});

test("the home page opens on the last Session once tonight's is over", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  await fakeEa.addMatch(
    win({
      matchId: "934300000000001",
      playedAt: new Date(Date.now() - 24 * 60 * MINUTE_MS),
    }),
  );
  await triggerPoll();
  await page.goto("/");
  const lead = leadSession(page);
  await expect(lead).toContainText("Last session, ");
  await expect(
    lead.getByRole("link", { name: "More about this session" }),
  ).toHaveAttribute("href", "/sessions/934300000000001");
});

test("an unknown Session is a 404", async ({ page, fakeEa, triggerPoll }) => {
  await recordTwoSessions(fakeEa, triggerPoll);
  // A Match that does not start its Session is no Session's ID either.
  for (const id of ["123", SESSIONS.older[1]]) {
    const res = await page.goto(`/sessions/${id}`);
    expect(res?.status()).toBe(404);
    await expect(page.getByText("Session not found")).toBeVisible();
    await expect(page.getByRole("link", { name: "All Matches" })).toBeVisible();
  }
});

test("both pages fit a 375px phone and use the width on desktop", async ({
  page,
  fakeEa,
  triggerPoll,
  viewport,
}) => {
  await recordTwoSessions(fakeEa, triggerPoll);
  const wide = viewport?.width ?? 1440;

  for (const path of ["/", `/sessions/${SESSIONS.newer[0]}`]) {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(path);
    await expect(page.locator('a[href^="/matches/9"]').first()).toBeVisible();
    await expectNoHorizontalScroll(page);

    if (wide >= 1024) {
      // Desktop sets a Session's two Matches side by side.
      await page.setViewportSize({ width: wide, height: 900 });
      const rows = page.getByRole("main").locator('a[href^="/matches/9"]');
      const [first, second] = [
        await rows.nth(0).boundingBox(),
        await rows.nth(1).boundingBox(),
      ];
      expect(first?.y).toBe(second?.y);
      await expectNoHorizontalScroll(page);
    }
  }
});
