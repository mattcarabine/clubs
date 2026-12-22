// page.evaluate callbacks run in the browser, so they need DOM types.
/// <reference lib="dom" />
import type { Page } from "@playwright/test";

import type { AddMatchBody } from "./fake-ea/control.ts";
import { openEveryStat, ourRecord, whyWeWin } from "./support/analysis.ts";
import {
  DROPPED_OUT,
  dnf,
  draw,
  lasting,
  loss,
  win,
  withLineup,
  withShots,
} from "./support/match-builders.ts";
import { profilePath } from "./support/profile.ts";
import { daysAgo, type Fake, record } from "./support/record.ts";
import { expect, test } from "./support/test.ts";
import { SESSION_CLOCK, serveSession } from "./support/writeups.ts";

// CLUBS-25: /analysis, the Outcome Split of Wins against Dropped Points, and
// the profile's "Wins vs draws and defeats" panel. CLUBS-110 set the page's
// order and cut what our Matches can't show.

/** Squad Members that exist only in these specs. */
const STAR = { id: "900000021", name: "Star Striker" };
const ROCK = { id: "900000022", name: "Rock Keeper" };
const BENCH = { id: "900000023", name: "Bench Warmer" };

test.beforeEach(async ({ fakeEa }) => {
  // Only the Matches each test adds, so every count is exact.
  for (const variant of ["leagueMatch", "playoffMatch", "friendlyMatch"]) {
    await fakeEa.setPayload("clubs/matches", [], variant);
  }
});

function region(page: Page, name: string) {
  return page.getByRole("region", { name, exact: true });
}

/** The row of a table whose row header matches `name`. */
function tableRow(page: Page, table: string, name: string | RegExp) {
  return page
    .getByRole("table", { name: table })
    .locator("tbody tr")
    .filter({ has: page.getByRole("rowheader", { name }) });
}

/** A row's figures by column header. */
async function rowFigures(
  page: Page,
  table: string,
  name: string | RegExp,
  headers: readonly string[],
) {
  const all = await page
    .getByRole("table", { name: table })
    .getByRole("columnheader")
    .allTextContents();
  const cells = tableRow(page, table, name).getByRole("cell");
  // The first column is the row header, so data cells start one along.
  return headers.map((h) => {
    const index = all.findIndex((text) => text.trim() === h);
    expect(index, `column ${h}`).toBeGreaterThan(0);
    return cells.nth(index - 1);
  });
}

/** 3 Wins and 3 losses, a day apart, a full 90 minutes each. */
function basicSplit(): AddMatchBody[] {
  return [
    ...[1, 2, 3].map((i) => lasting(win(daysAgo(10 - i)), 90)),
    ...[4, 5, 6].map((i) => lasting(loss(daysAgo(10 - i)), 90)),
  ];
}

test("the page runs in the agreed order, without the sections the data didn't support", async ({
  page,
  fakeEa,
  fakeAnthropic,
  triggerPoll,
}) => {
  const matchIds = await serveSession(fakeEa, {
    idPrefix: "93511000000000",
    startedMinutesAgo: 120,
    results: ["W", "L"],
  });
  await fakeAnthropic.reply({
    recap: "A split night.",
    matchReports: matchIds.map((matchId) => ({
      matchId,
      report: "Hard fought.",
      headline: "Honours even",
    })),
    stateOfTheClub: "Finding our feet.",
  });
  await triggerPoll(SESSION_CLOCK);
  await record(fakeEa, triggerPoll, basicSplit());

  await page.goto("/analysis");
  await expect(page.locator("main h2")).toHaveText([
    "Ups and downs",
    "State of the club",
    "Who we're up against",
    "Why we win, why we lose",
    "Squad members",
    "Line-ups",
    "Choices on the ball",
  ]);
  // What ignores the filters sits above them, and our record right below.
  const sections = page.locator(
    "main section[aria-label]:not(section[aria-label] section)",
  );
  const labels = await sections.evaluateAll((all) =>
    all.map((s) => s.getAttribute("aria-label")),
  );
  expect(labels.slice(0, 5)).toEqual([
    "Ups and downs",
    "State of the club",
    "Stats filters",
    "Our record",
    "Who we're up against",
  ]);
  for (const gone of [
    "Top findings",
    "Results",
    "Trend",
    "Circumstances",
    "After a result",
    "Win chance",
    "Season snapshot",
    "Over time",
  ]) {
    await expect(region(page, gone), gone).toHaveCount(0);
  }
  await expect(page.getByRole("main")).not.toContainText(
    /win streak|unbeaten run|expected|with and without|time of night/i,
  );
});

test("with no Matches it says how many more are needed and gives no reasons", async ({
  page,
}) => {
  await page.goto("/analysis");
  await expect(page.getByText("Not enough matches yet")).toBeVisible();
  await expect(
    page.getByText("3 more wins and 3 more draws or defeats", {
      exact: false,
    }),
  ).toBeVisible();
  await expect(whyWeWin(page)).toHaveCount(0);
  await expect(ourRecord(page)).toHaveCount(0);
});

test("with fewer than 3 draws or defeats it says how many more are needed", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  await record(fakeEa, triggerPoll, [
    win(daysAgo(5)),
    win(daysAgo(4)),
    win(daysAgo(3)),
    loss(daysAgo(2)),
    loss(daysAgo(1)),
  ]);

  await page.goto("/analysis");
  await expect(page.getByText("Not enough matches yet")).toBeVisible();
  await expect(page.getByText(": 1 more draw or defeat.")).toBeVisible();
  await expect(whyWeWin(page)).toHaveCount(0);
  await expect(ourRecord(page)).toContainText("Won 3, drawn 0, lost 2");
});

test("draws count as Dropped Points and DNF Matches count by their outcome", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  await record(fakeEa, triggerPoll, [
    win(daysAgo(6)),
    win(daysAgo(5)),
    dnf({ ourWin: true, ...daysAgo(4) }),
    draw(daysAgo(3)),
    dnf({ ourWin: false, ...daysAgo(2) }),
  ]);

  // 3 Wins (one a DNF) and 2 Dropped Points (a draw and a DNF loss).
  await page.goto("/analysis");
  await expect(page.getByText(": 1 more draw or defeat.")).toBeVisible();

  await fakeEa.addMatch(draw(daysAgo(1)));
  await triggerPoll();
  await page.reload();
  await expect(whyWeWin(page)).toBeVisible();
  await expect(ourRecord(page)).toContainText("Won 3, drawn 2, lost 1");
  await expect(ourRecord(page)).toContainText("50% won");
});

test("a DNF stopped at 45 minutes adds per-90 values, not raw totals", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  await record(fakeEa, triggerPoll, [
    ...[7, 6, 5].map((d) => withShots(lasting(win(daysAgo(d)), 90), 10)),
    // 5 shots in 45 minutes is 10 per 90; a raw average would give 8.75.
    withShots(lasting(dnf({ ourWin: true, ...daysAgo(4) }), 45), 5),
    ...[3, 2, 1].map((d) => withShots(lasting(loss(daysAgo(d)), 90), 4)),
  ]);

  await page.goto("/analysis");
  // The full table is folded away until it is asked for.
  const ours = page.getByRole("table", {
    name: "Performance in wins against draws and defeats",
    exact: true,
  });
  await expect(ours).toBeHidden();
  await openEveryStat(page);
  await expect(ours).toBeVisible();
  const shots = tableRow(
    page,
    "Performance in wins against draws and defeats",
    "Shots per 90",
  );
  await expect(shots.getByRole("cell").nth(0)).toHaveText("10.0");
  await expect(shots.getByRole("cell").nth(1)).toHaveText("4.0");
  // CLUBS-93: the gap is wins minus draws and defeats, and the bigger figure is marked.
  await expect(shots.getByRole("cell").nth(2)).toHaveText("+6.0");
  await expect(shots.getByRole("cell").nth(0).locator("strong")).toHaveText(
    "10.0",
  );
  // Every built Match has the same passing, and no one makes a save.
  const section = whyWeWin(page);
  await expect(section.locator("[data-level]").first()).toContainText(
    /About the same either way: .*pass completion/,
  );
  await expect(
    tableRow(
      page,
      "Performance in wins against draws and defeats",
      "Pass completion",
    ),
  ).toHaveCount(0);
  await expect(section).not.toContainText(/saves per 90/i);
});

test("shots are part of the result, never a reason (CLUBS-112)", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  const builds = Array.from({ length: 20 }, (_, i) =>
    i < 10
      ? withShots(lasting(win(daysAgo(30 - i)), 90), 12)
      : withShots(lasting(loss(daysAgo(30 - i)), 90), 9),
  );
  await record(fakeEa, triggerPoll, builds);

  await page.goto("/analysis");
  await expect(whyWeWin(page)).toContainText(
    "Shots are part of the result, not a reason for it: we take 12.0 per 90 minutes in wins and 9.0 in draws and defeats.",
  );
  await expect(
    whyWeWin(page)
      .getByRole("listitem")
      .filter({ hasText: /shots per 90/i }),
  ).toHaveCount(0);
});

test("a Match a Squad Member dropped out of is in no line-up (CLUBS-103)", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  // Star plays 3 Wins, misses 3 losses, and drops out of 3 more Wins: EA
  // keeps no minutes and no stats of theirs in those.
  await record(fakeEa, triggerPoll, [
    ...[9, 8, 7].map((d) =>
      withLineup(win(daysAgo(d)), [{ player: ROCK }, { player: STAR }]),
    ),
    ...[6, 5, 4].map((d) => withLineup(loss(daysAgo(d)), [{ player: ROCK }])),
    ...[3, 2, 1].map((d) =>
      withLineup(win(daysAgo(d)), [
        { player: ROCK },
        { player: STAR, rating: 3, stats: DROPPED_OUT },
      ]),
    ),
  ]);

  await page.goto("/analysis");
  // Who played the last 3 is not known, so Rock alone is the 3 losses.
  const lineups = page
    .getByRole("table", { name: "Line-up performance" })
    .locator("tbody tr");
  await expect(lineups).toHaveCount(2);
  await expect(lineups.nth(0).getByRole("listitem")).toHaveText([
    ROCK.name,
    STAR.name,
  ]);
  await expect(lineups.nth(0).getByRole("cell")).toContainText(["3", "100%"]);
  await expect(lineups.nth(1).getByRole("listitem")).toHaveText([ROCK.name]);
  await expect(lineups.nth(1).getByRole("cell")).toContainText(["3", "0%"]);
});

test("a club's totals are not sampled in a Match one of its players dropped out of (CLUBS-103)", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  // `withShots` gives the shots to the lower ID, Rock.
  const both = [{ player: ROCK }, { player: BENCH }];
  // Only shots differ: 12 in every Win played out, 9 in every loss.
  const wins = [9, 8, 7].map((d) =>
    withShots(withLineup(lasting(win(daysAgo(d)), 90), both), 12),
  );
  const losses = [6, 5, 4].map((d) =>
    withShots(withLineup(lasting(loss(daysAgo(d)), 90), both), 9),
  );
  // Bench dropped out of 3 more Wins. Rock's 1 shot is not the team's, so
  // these never pull our shots in Wins down to 6.5.
  const left = [3, 2, 1].map((d) =>
    withShots(
      withLineup(lasting(win(daysAgo(d)), 90), [
        { player: ROCK },
        { player: BENCH, rating: 3, stats: DROPPED_OUT },
      ]),
      1,
    ),
  );
  await record(fakeEa, triggerPoll, [...wins, ...losses, ...left]);

  await page.goto("/analysis");
  await expect(whyWeWin(page)).toContainText(
    "we take 12.0 per 90 minutes in wins and 9.0 in draws and defeats.",
  );
});

/** STAR up front, then in defensive midfield, a Match a day with these outcomes. */
async function recordPositions(
  fakeEa: Fake,
  triggerPoll: () => Promise<void>,
  forward: ("W" | "L")[],
  midfield: ("W" | "L")[],
) {
  const build = (o: "W" | "L", d: number, pos: string) =>
    withLineup((o === "W" ? win : loss)(daysAgo(d)), [
      { player: STAR, pos },
      { player: ROCK, pos: "goalkeeper" },
    ]);
  let day = forward.length + midfield.length;
  await record(fakeEa, triggerPoll, [
    ...forward.map((o) => build(o, day--, "forward")),
    ...midfield.map((o) => build(o, day--, "midfielder")),
  ]);
}

test("each FilterBar dimension changes the results", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  // An old Win, 40 days ago.
  await fakeEa.addMatch(win(daysAgo(40)));
  await triggerPoll();

  // 3 Wins and 3 losses in the last 10 days, then a Playoff loss and a DNF
  // loss today.
  await record(fakeEa, triggerPoll, [
    ...basicSplit(),
    loss({ matchType: "playoffMatch", playedAt: new Date() }),
    dnf({ ourWin: false, playedAt: new Date(Date.now() + 60_000) }),
  ]);

  await page.goto("/analysis");
  await expect(ourRecord(page)).toContainText("Won 4, drawn 0, lost 5");

  await page.goto("/analysis?types=league");
  await expect(ourRecord(page)).toContainText("Won 4, drawn 0, lost 4");

  await page.goto("/analysis?types=playoff");
  await expect(ourRecord(page)).toContainText("Won 0, drawn 0, lost 1");
  await expect(page.getByText("Not enough matches yet")).toBeVisible();

  // An old link's `dnf=0` is ignored (CLUBS-91).
  await page.goto("/analysis?dnf=0");
  await expect(ourRecord(page)).toContainText("Won 4, drawn 0, lost 5");

  await page.goto("/analysis?range=30d");
  await expect(ourRecord(page)).toContainText("Won 3, drawn 0, lost 5");
});

test("the Squad members table has a row for each job someone has done 10 times, and names who is left out (CLUBS-110)", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  // Star: 10 up front (6 won), then 10 in defensive midfield (3 won).
  await recordPositions(
    fakeEa,
    triggerPoll,
    [..."WWWWWWLLLL"] as ("W" | "L")[],
    [..."WWWLLLLLLL"] as ("W" | "L")[],
  );
  // And one in goal, with Bench up front.
  await record(fakeEa, triggerPoll, [
    withLineup(win({ playedAt: new Date() }), [
      { player: STAR, pos: "goalkeeper" },
      { player: BENCH, pos: "forward" },
    ]),
  ]);

  await page.goto("/analysis");
  const table = "Squad members in wins against draws and defeats";
  await expect(tableRow(page, table, STAR.name)).toHaveCount(2);
  for (const [job, wins, dropped] of [
    ["Up front", "6", "4"],
    ["Defensive midfield", "3", "7"],
  ]) {
    const [playedW, playedDl] = await rowFigures(
      page,
      table,
      new RegExp(`${STAR.name}\\s*${job}`),
      ["Played W", "Played D/L"],
    );
    await expect(playedW).toHaveText(wins);
    await expect(playedDl).toHaveText(dropped);
  }
  // Rock only kept goal.
  await expect(tableRow(page, table, ROCK.name)).toHaveCount(1);
  await expect(tableRow(page, table, ROCK.name)).toContainText("In goal");
  await expect(tableRow(page, table, BENCH.name)).toHaveCount(0);
  await expect(region(page, "Squad members")).toContainText(
    "Left out with fewer than 10 matches in a job: Bench Warmer up front (1), Star Striker in goal (1).",
  );
});

test("with nobody at 10 matches in one job, the Squad members table says so", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  await recordPositions(fakeEa, triggerPoll, ["W", "W", "L"], ["L", "L", "W"]);
  await page.goto("/analysis");
  await expect(
    region(page, "Squad members").getByText(
      "Nobody has played 10 matches in one job in these filters.",
    ),
  ).toBeVisible();
});

test("the profile panel shows Wins against Dropped Points for one job", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  await recordPositions(fakeEa, triggerPoll, ["W", "W", "L"], ["L", "L", "W"]);

  const panel = () => region(page, "Wins vs draws and defeats");
  const apps = () =>
    panel()
      .getByRole("table", { name: "Wins against draws and defeats" })
      .locator("tbody tr")
      .filter({ has: page.getByRole("rowheader", { name: "Matches" }) })
      .getByRole("cell");
  // In defensive midfield: 1 Win, 2 losses.
  await page.goto(profilePath(STAR.id, "matches", "job=defensive-midfield"));
  await expect(apps()).toHaveText(["1", "2"]);
  // CLUBS-98: named in plain words, never "Dropped Points".
  await expect(
    panel().getByRole("columnheader", { name: "Draws and defeats" }),
  ).toBeVisible();
  await expect(panel().getByText(/dropped points/i)).toHaveCount(0);

  // Up front, the default on a tie: the other way round.
  await page.goto(profilePath(STAR.id, "matches"));
  await expect(apps()).toHaveText(["2", "1"]);
});

test.describe("on a 375px phone", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("Analysis fits without horizontal page scroll and the nav includes it", async ({
    page,
    fakeEa,
    triggerPoll,
  }) => {
    await recordPositions(
      fakeEa,
      triggerPoll,
      ["W", "W", "L"],
      ["L", "L", "W"],
    );
    await fakeEa.addMatch(withLineup(win(daysAgo(1)), [{ player: BENCH }]));
    await triggerPoll();

    for (const path of ["/analysis", profilePath(STAR.id, "matches")]) {
      await page.goto(path);
      await expect(page.locator("h1")).toBeVisible();
      if (path === "/analysis") await openEveryStat(page);
      const fits = await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      );
      expect(fits, path).toBe(true);
    }

    const nav = page.getByRole("navigation", { name: "Primary" });
    const analysis = nav.getByRole("link", { name: "Analysis" });
    await expect(analysis).toBeVisible();
    // Every nav item fits on screen without scrolling the nav.
    const box = await analysis.boundingBox();
    expect(box && box.x + box.width).toBeLessThanOrEqual(375);
  });
});

test("the nav links to Analysis", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "Primary" })
    .getByRole("link", { name: "Analysis" })
    .click();
  await expect(page).toHaveURL(/\/analysis$/);
  await expect(page.locator("h1")).toHaveText("Analysis");
});

test("where EA has us now leads Analysis, unchanged by the filters", async ({
  page,
  triggerPoll,
}) => {
  await triggerPoll();
  for (const path of ["/analysis", "/analysis?range=7d"]) {
    await page.goto(path);
    const upsAndDowns = region(page, "Ups and downs");
    await expect(upsAndDowns).toContainText("The filters don't change these");
    await expect(upsAndDowns).toContainText("1632");
    await expect(upsAndDowns).toContainText("55-18-39");
    // The recorded leaderboard's `currentDivision` is 3.
    await expect(
      upsAndDowns.getByText("Division 2", { exact: true }),
    ).toBeVisible();
  }

  await page.goto("/");
  await expect(region(page, "Ups and downs")).toHaveCount(0);
});
