// page.evaluate callbacks run in the browser, so they need DOM types.
/// <reference lib="dom" />
import type { Page } from "@playwright/test";

import {
  dnf,
  draw,
  loss,
  OUR_CLUB_ID,
  recordedLeagueMatches,
  win,
  withLineup,
} from "./support/match-builders.ts";
import { leadSession, matchList } from "./support/match-list.ts";
import { expect, test } from "./support/test.ts";

// The home page at `/`: the Matches list (CLUBS-58, ADR 0008), led by the
// last Session (CLUBS-114) and refreshing itself after a Poll (CLUBS-7, CLUBS-46).

/** The newest recorded Competitive Match, from Our Club's point of view. */
function newestFixtureMatch() {
  const [match] = recordedLeagueMatches();
  const opponentId = Object.keys(match.clubs).find((id) => id !== OUR_CLUB_ID);
  if (!opponentId) throw new Error("Recorded match has no Opponent");
  const opponent = match.clubs[opponentId];
  return {
    goalsFor: Number(match.clubs[OUR_CLUB_ID].goals),
    goalsAgainst: Number(opponent.goals),
    opponentName: opponent.details?.name ?? opponentId,
  };
}

/** The latest Match: the last of the lead Session's, which run in the order they were played. */
function latestMatch(page: Page) {
  return leadSession(page).getByRole("listitem").last();
}

test("opens on the last session, ending with the latest Match from the fixture", async ({
  page,
  triggerPoll,
}) => {
  await triggerPoll();
  await page.goto("/");

  const { goalsFor, goalsAgainst, opponentName } = newestFixtureMatch();
  // The title is the Session's record in words, never a zero.
  const title = page.getByRole("heading", { level: 1 });
  await expect(title).toHaveText(
    /^(Won|Drew|Lost) [1-9]\d*(, (drew|lost) [1-9]\d*)*$/,
  );
  const latest = latestMatch(page);
  await expect(latest).toContainText(`${goalsFor}–${goalsAgainst}`);
  await expect(latest).toContainText(opponentName);
  // League Matches are the norm, so nothing says so.
  await expect(leadSession(page)).not.toContainText("League");
  await expect(latest.getByRole("link")).toHaveAttribute(
    "href",
    /^\/matches\/\d+$/,
  );
  await expect(page.getByText("Updated just now")).toBeVisible();
});

test("the last session shows who played, best rated first, and is not listed again below", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  await fakeEa.setPayload("clubs/matches", [], "leagueMatch");
  const hour = 3_600_000;
  const KAB = { id: "914000001", name: "Kabeeble" };
  const TREV = { id: "914000002", name: "Trevor" };
  await fakeEa.addMatch(
    win({
      matchId: "914000000000001",
      playedAt: new Date(Date.now() - 30 * hour),
    }),
  );
  await fakeEa.addMatch(
    withLineup(
      loss({
        matchId: "914000000000002",
        playedAt: new Date(Date.now() - 25 * hour),
      }),
      [
        { player: TREV, rating: 6.5 },
        { player: KAB, goals: 1, rating: 8.4 },
      ],
    ),
  );
  await triggerPoll();
  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Lost 1");
  const table = leadSession(page).getByRole("table", {
    name: "Everyone who played, best rated first",
  });
  await expect(table.getByRole("rowheader")).toHaveText([KAB.name, TREV.name]);
  // Played, Goals, Assists, Rating.
  await expect(
    table.getByRole("row", { name: /^Kabeeble/ }).getByRole("cell"),
  ).toHaveText(["1", "1", "0", "8.4"]);
  await table.getByRole("link", { name: KAB.name }).click();
  await expect(page).toHaveURL(`/players/${KAB.id}`);
  await page.goBack();

  // Each Match is on the page once.
  await expect(page.locator('a[href="/matches/914000000000002"]')).toHaveCount(
    1,
  );
  const earlier = page.getByRole("region", { name: /^Session, / });
  await expect(earlier).toHaveCount(1);
  await expect(
    earlier.locator('a[href="/matches/914000000000001"]'),
  ).toBeVisible();

  const noSideScroll = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth,
  );
  expect(noSideScroll).toBe(true);
});

test("changing the filter keeps it on screen, with its focus, as the last session goes", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  await fakeEa.addMatch(win({ matchType: "playoffMatch" }));
  await triggerPoll();
  await page.goto("/");
  await expect(page.getByText("Updated just now")).toBeVisible();

  const league = page.getByRole("button", { name: "League", exact: true });
  await league.scrollIntoViewIfNeeded();
  await league.focus();
  for (const leads of [0, 1]) {
    await page.keyboard.press("Enter");
    await expect(leadSession(page)).toHaveCount(leads);
    await expect(league).toBeInViewport();
    await expect(league).toBeFocused();
  }
});

test("green fills a win's score and nothing else, and every score says its result", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  await fakeEa.setPayload("clubs/matches", [], "leagueMatch");
  const now = Date.now();
  const at = (minutes: number) => new Date(now - minutes * 60_000);
  // An earlier Session and the last one, each with every result.
  for (const [i, start] of [600, 300].entries()) {
    await fakeEa.addMatch(
      win({ matchId: `91500000000000${i}1`, playedAt: at(start) }),
    );
    await fakeEa.addMatch(
      draw({ matchId: `91500000000000${i}2`, playedAt: at(start - 20) }),
    );
    await fakeEa.addMatch(
      loss({ matchId: `91500000000000${i}3`, playedAt: at(start - 40) }),
    );
  }
  await triggerPoll();
  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Won 1, drew 1, lost 1",
  );
  const WIN = "rgb(122, 201, 67)";
  for (const session of await matchList(page).all()) {
    const matches = session.getByRole("listitem");
    for (const [i, word] of ["Won", "Drew", "Lost"].entries()) {
      const match = matches.nth(i);
      await expect(match.getByText(word, { exact: true })).toBeVisible();
      const greens = await match
        .locator("*")
        .evaluateAll(
          (els, green) =>
            els.filter((el) => getComputedStyle(el).backgroundColor === green)
              .length,
          WIN,
        );
      expect(greens, word).toBe(word === "Won" ? 1 : 0);
    }
  }
});

test("only a playoff is named, and a rage quit says who quit", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  await fakeEa.addMatch(win({ matchType: "playoffMatch" }));
  await fakeEa.addMatch(dnf());
  await triggerPoll();
  await page.goto("/");

  await expect(latestMatch(page)).toContainText(/\d{2}:\d{2}, they rage quit$/);
  await expect(
    leadSession(page)
      .getByRole("listitem")
      .filter({ hasText: /\d{2}:\d{2}, playoff$/ }),
  ).toHaveCount(1);
  await expect(page.getByRole("main")).not.toContainText("DNF");
});

test("clicking the latest Match opens its Match page", async ({
  page,
  triggerPoll,
}) => {
  await triggerPoll();
  await page.goto("/");

  const { opponentName } = newestFixtureMatch();
  await latestMatch(page).getByRole("link").click();
  await expect(page).toHaveURL(/\/matches\/\d+$/);
  await expect(
    page.getByRole("heading", { level: 1, name: `v ${opponentName}` }),
  ).toBeVisible();
});

test("picks up a new result after 60s without a reload", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  await page.clock.install();
  await triggerPoll();
  await page.goto("/");
  const { goalsFor, goalsAgainst } = newestFixtureMatch();
  await expect(latestMatch(page)).toContainText(`${goalsFor}–${goalsAgainst}`);
  // Survives only if the page is not reloaded.
  await page.evaluate(() => {
    (window as unknown as { stayedOpen: boolean }).stayedOpen = true;
  });

  await fakeEa.addMatch(win({ goalsFor: 7, goalsAgainst: 0 }));
  await triggerPoll();
  await expect(latestMatch(page)).not.toContainText("7–0");

  await page.clock.fastForward("01:00");
  await expect(latestMatch(page)).toContainText("7–0");
  expect(
    await page.evaluate(
      () => (window as unknown as { stayedOpen?: boolean }).stayedOpen,
    ),
  ).toBe(true);
});

test("an open home page reloads nothing after a Poll that finds nothing new, but shows the new Poll time", async ({
  page,
  request,
  triggerPoll,
}) => {
  await page.clock.install();
  // The next two Polls rate the Opponents the first one recorded.
  for (let i = 0; i < 3; i++) await triggerPoll();
  const aged = await request.post("/__test/poll-runs/age?minutes=120");
  expect(aged.ok()).toBe(true);
  await page.goto("/");
  await expect(page.getByText("Updated 2 hr ago")).toBeVisible();

  // Page data reloads go to `*.data`; the Poll check does not.
  const reloads: string[] = [];
  page.on("request", (req) => {
    if (new URL(req.url()).pathname.endsWith(".data")) reloads.push(req.url());
  });
  await triggerPoll();
  await page.clock.fastForward("01:00");

  // The page clock ran a minute ahead of the Poll, so either reading is fresh.
  await expect(page.getByText(/^Updated (just now|1 min ago)$/)).toBeVisible();
  await expect(page.getByText("Stale:")).toHaveCount(0);
  expect(reloads).toEqual([]);
});

test("warns when the last successful Poll was 2 hours ago", async ({
  page,
  request,
  triggerPoll,
}) => {
  await triggerPoll();
  const aged = await request.post("/__test/poll-runs/age?minutes=120");
  expect(aged.ok()).toBe(true);

  await page.goto("/");
  await expect(page.getByText("Stale:")).toBeVisible();
  await expect(page.getByText("Updated 2 hr ago")).toBeVisible();
});

test("shows a friendly empty state with an empty database", async ({
  page,
}) => {
  await page.goto("/");

  await expect(page.getByText("No matches", { exact: true })).toBeVisible();
  await expect(leadSession(page)).toHaveCount(0);
  await expect(page.getByText(/Updated/)).toHaveCount(0);
});

test("a filtered page has no lead session, only the list", async ({
  page,
  triggerPoll,
}) => {
  await triggerPoll();
  // Not a date range: the recorded Matches only get older.
  await page.goto("/?types=league");
  await expect(
    page.getByRole("region", { name: /^Session, / }).first(),
  ).toBeVisible();
  await expect(leadSession(page)).toHaveCount(0);
  await expect(
    page.getByRole("heading", { level: 1, name: "Matches" }),
  ).toBeVisible();
});

test("the old Matches and Sessions addresses redirect home, keeping the filter", async ({
  page,
  triggerPoll,
}) => {
  await triggerPoll();
  for (const path of ["/matches", "/sessions"]) {
    await page.goto(`${path}?range=30d`);
    await expect(page).toHaveURL(/\/\?range=30d$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Matches" }),
    ).toBeVisible();
  }
});

test("the nav is the four tabs of ADR 0008, and Opponent pages still load by URL", async ({
  page,
  triggerPoll,
}) => {
  await triggerPoll();
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Primary" });
  await expect(nav.getByRole("link")).toHaveText([
    "Matches",
    "Squad",
    "Analysis",
    "Milestones",
  ]);
  await expect(nav.getByRole("link", { name: "Matches" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  // A Match page still links to its Opponent, and the list still loads.
  await latestMatch(page).getByRole("link").click();
  await page.getByRole("link", { name: /^Every match against / }).click();
  await expect(page).toHaveURL(/\/opponents\/\d+$/);
  await page.goto("/opponents");
  await expect(
    page.getByRole("heading", { level: 1, name: "Opponents" }),
  ).toBeVisible();
});
