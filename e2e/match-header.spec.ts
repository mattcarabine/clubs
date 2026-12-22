// page.evaluate callbacks run in the browser, so they need DOM types.
/// <reference lib="dom" />
import type { Locator, Page } from "@playwright/test";

import type { AddMatchBody } from "./fake-ea/control.ts";
import { dnf, draw, loss, OUR_CLUB_ID, win } from "./support/match-builders.ts";
import { bare } from "./support/match-events.ts";
import { expect, test } from "./support/test.ts";

// CLUBS-116: a Match page opens on its score, the result in words and who it
// was against, with one table of stats for both clubs.

const CLUB_NAME = "A Bloo Bloo";
/** CLUBS-22's moment format, e.g. "Sat 17 Oct, 22:49" (a year only outside this one). */
const MOMENT =
  /(Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d{1,2} [A-Z][a-z]{2}( \d{4})?, \d{2}:\d{2}/;

function opponentId(body: AddMatchBody): string {
  const id = Object.keys(body.match.clubs).find((c) => c !== OUR_CLUB_ID);
  if (!id) throw new Error("Built Match has no Opponent");
  return id;
}

/** Renames the built Match's Opponent. */
function against(body: AddMatchBody, name: string): AddMatchBody {
  const club = body.match.clubs[opponentId(body)];
  club.details = { ...club.details, name };
  return body;
}

/** Sets the Opponent's `crestAssetId`, or removes it. */
function withCrest(
  body: AddMatchBody,
  crestAssetId: string | undefined,
): AddMatchBody {
  const club = body.match.clubs[opponentId(body)];
  club.details = {
    ...club.details,
    customKit: { ...club.details?.customKit, crestAssetId },
  };
  return body;
}

function header(page: Page): Locator {
  return page.getByRole("region", { name: "Score" });
}

test("the score says the result in words, and only a win is green", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  const cases = [
    { body: win({ matchId: "31001" }), word: "Won", green: true },
    { body: draw({ matchId: "31002" }), word: "Drew", green: false },
    { body: loss({ matchId: "31003" }), word: "Lost", green: false },
    // A rage quit keeps the plain result; the line under it says who quit.
    { body: dnf({ matchId: "31004" }), word: "Won", green: true },
    {
      body: dnf({ matchId: "31005", ourWin: false }),
      word: "Lost",
      green: false,
    },
  ];
  for (const { body } of cases) await fakeEa.addMatch(body);
  await triggerPoll();

  for (const { body, word, green } of cases) {
    await page.goto(`/matches/${body.match.matchId}`);
    const score = header(page).getByTestId("score");
    await expect(score).toContainText(word);
    const isWinGreen = await score.evaluate((el) => {
      const probe = document.createElement("span");
      probe.style.color = "var(--color-win)";
      document.body.append(probe);
      const want = getComputedStyle(probe).color;
      probe.remove();
      return getComputedStyle(el).backgroundColor === want;
    });
    expect(isWinGreen, word).toBe(green);
  }
});

test("the title names the Opponent, with when it was and anything unusual", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  await fakeEa.addMatch(
    against(
      win({ matchId: "31010", matchType: "playoffMatch" }),
      "Northside Athletic",
    ),
  );
  await fakeEa.addMatch(
    against(dnf({ matchId: "31011" }), "Northside Athletic"),
  );
  await triggerPoll();

  await page.goto("/matches/31010");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "v Northside Athletic",
  );
  await expect(header(page)).toContainText(MOMENT);
  await expect(header(page)).toContainText(", playoff");
  await header(page)
    .getByRole("link", { name: "Every match against Northside Athletic" })
    .click();
  await expect(page).toHaveURL(/\/opponents\/\d+$/);

  // A league match is the norm, so it goes without saying.
  await page.goto("/matches/31011");
  await expect(header(page)).toContainText(", they rage quit");
  await expect(header(page)).not.toContainText(/league/i);
  await header(page)
    .getByRole("link", { name: "The rest of the session" })
    .click();
  await expect(page).toHaveURL(/\/sessions\/\d+$/);
});

test("the match stats compare both clubs' shots, pass % and tackles", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  // Without Match Events nothing is restored, so EA's named stats are the totals.
  const body = against(bare(win({ matchId: "31020" })), "Northside Athletic");
  await fakeEa.addMatch(body);
  await triggerPoll();

  const totals = (clubId: string) => {
    const players = Object.values(body.match.players[clubId]);
    const sum = (
      field: "shots" | "passesmade" | "passattempts" | "tacklesmade",
    ) => players.reduce((total, p) => total + Number(p[field]), 0);
    return [
      String(sum("shots")),
      `${Math.round((sum("passesmade") / sum("passattempts")) * 100)}%`,
      String(sum("tacklesmade")),
    ];
  };
  const ours = totals(OUR_CLUB_ID);
  const theirs = totals(opponentId(body));

  await page.goto("/matches/31020");
  const table = page.getByRole("table", { name: "Match stats" });
  await expect(
    table.getByRole("columnheader", { name: CLUB_NAME }),
  ).toBeVisible();
  await expect(
    table.getByRole("columnheader", { name: "Northside Athletic" }),
  ).toBeVisible();
  for (const [i, label] of ["Shots", "Pass %", "Tackles"].entries()) {
    const figures = table
      .getByRole("row")
      .filter({ has: page.getByRole("rowheader", { name: label }) })
      .locator("[data-figure]");
    await expect(figures).toHaveText([ours[i], theirs[i]]);
  }
});

test("the match stats are hidden when EA sent no Opponent Appearances", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  const body = win({ matchId: "31021" });
  delete body.match.players[opponentId(body)];
  await fakeEa.addMatch(body);
  await triggerPoll();

  await page.goto("/matches/31021");
  await expect(header(page).getByTestId("score")).toBeVisible();
  await expect(page.getByRole("table", { name: "Match stats" })).toHaveCount(0);
});

// CLUBS-72: real crests, never placeholder letters.
test("the Opponent has its crest from EA beside its name", async ({
  page,
  fakeEa,
  triggerPoll,
  eaCrests,
}) => {
  await fakeEa.addMatch(withCrest(loss({ matchId: "31030" }), "99161008"));
  await triggerPoll();

  await page.goto("/matches/31030");
  const crest = header(page).getByTestId("club-crest");
  await expect(crest).toBeVisible();
  await expect(crest).toHaveAttribute("src", /l99161008\.png$/);
  // Our Club never uses EA's crest, only the one we have.
  expect(eaCrests.requests()).toEqual([
    expect.stringMatching(/l99161008\.png$/),
  ]);
});

test("an Opponent whose crest fails to load shows its name alone", async ({
  page,
  fakeEa,
  triggerPoll,
  eaCrests,
}) => {
  eaCrests.fail();
  await fakeEa.addMatch(withCrest(loss({ matchId: "31031" }), "99161008"));
  await triggerPoll();

  await page.goto("/matches/31031");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(header(page).locator("img")).toHaveCount(0);
});

test("an Opponent EA sent no crest for shows its name alone", async ({
  page,
  fakeEa,
  triggerPoll,
  eaCrests,
}) => {
  await fakeEa.addMatch(withCrest(loss({ matchId: "31032" }), undefined));
  await triggerPoll();

  await page.goto("/matches/31032");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(header(page).locator("img")).toHaveCount(0);
  expect(eaCrests.requests()).toEqual([]);
});

test("a long name wraps in full at 375px and nothing scrolls sideways", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  const longName = "Real Gravesend Rovers Football Club";
  await fakeEa.addMatch(against(win({ matchId: "31050" }), longName));
  await triggerPoll();
  await page.setViewportSize({ width: 375, height: 800 });

  await page.goto("/matches/31050");
  await page.evaluate(() => document.fonts.ready);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    `v ${longName}`,
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
