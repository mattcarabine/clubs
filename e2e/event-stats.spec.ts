// page.evaluate callbacks run in the browser, so they need DOM types.
/// <reference lib="dom" />
import type { Page } from "@playwright/test";

import type { AddMatchBody } from "./fake-ea/control.ts";
import {
  DROPPED_OUT,
  loss,
  OUR_CLUB_ID,
  win,
} from "./support/match-builders.ts";
import { profilePath, versusRow } from "./support/profile.ts";
import { jobTable, memberCell, overallTable } from "./support/squad-tables.ts";
import { expect, test } from "./support/test.ts";

// CLUBS-85: the Squad table and profiles rebuilt around Match Events. The
// profile's tabs (CLUBS-115) hold them by part of the game.

/** In every recorded Match, as midfielders for Our Club. */
const KABEEBLE = "256171605";
const TINBS = "380993182";
/** The recorded Opponent, and its midfielder who plays the whole Match. */
const OPPONENT_ID = "356611";
const THEIR_MIDFIELDER = "1011157123282";

const PROFILE = profilePath(KABEEBLE);
const FULL_MATCH = 90 * 60;

type Events = Record<number, number>;

/** A built Match with every player's Match Events removed, so each test sets its own. */
function bare(fake: AddMatchBody): AddMatchBody {
  for (const players of Object.values(fake.match.players)) {
    for (const player of Object.values(players)) {
      for (const field of Object.keys(player)) {
        if (field.startsWith("match_event_aggregate_")) delete player[field];
      }
    }
  }
  return fake;
}

/** Gives one player exactly these Match Events over exactly 90 minutes. */
function playing(
  fake: AddMatchBody,
  clubId: string,
  playerId: string,
  events: Events,
  stats: Record<string, string> = {},
): AddMatchBody {
  Object.assign(fake.match.players[clubId][playerId], {
    secondsPlayed: String(FULL_MATCH),
    match_event_aggregate_0: Object.entries(events)
      .map(([code, count]) => `${code}:${count}`)
      .join(","),
    ...stats,
  });
  return fake;
}

function section(page: Page, name: string) {
  return page.getByRole("region", { name, exact: true });
}

/** Their midfielder's Match Events, a defensive midfielder as Kabeeble is. */
function opposing(match: AddMatchBody, events: Events) {
  return playing(match, OPPONENT_ID, THEIR_MIDFIELDER, events, {
    archetypeid: "5",
  });
}

test.beforeEach(async ({ fakeEa }) => {
  // Only the Matches each test adds, so every figure is exact.
  for (const variant of ["leagueMatch", "playoffMatch", "friendlyMatch"]) {
    await fakeEa.setPayload("clubs/matches", [], variant);
  }
});

test("a profile says how much of what the team did was theirs", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  // Kabeeble: a goal and a second assist of our 3, 3 of our 4 shots on
  // target, 2 of the 4 times we won the ball, 3 of the 4 times we lost it.
  const match = bare(win({ goalsFor: 3, goalsAgainst: 1 }));
  playing(match, OUR_CLUB_ID, KABEEBLE, {
    214: 1,
    115: 1,
    217: 3,
    108: 1,
    109: 1,
    106: 3,
  });
  playing(match, OUR_CLUB_ID, TINBS, { 217: 1, 109: 2, 106: 1 });
  await fakeEa.addMatch(match);
  await triggerPoll();

  await page.goto(profilePath(KABEEBLE, "attacking"));
  const share = (id: string) =>
    versusRow(section(page, "Share of the team"), id);
  // One goal can count for its scorer and both passers, so goals have no
  // even share beside them.
  await expect(share("goals")).toHaveText(
    /^Of our goals, scored or set up\s*Kabeeble\s*67% \(2 of 3\)$/,
  );
  await expect(share("shotsOnTarget")).toHaveText(
    /^Of our shots on target\s*Kabeeble\s*75% \(3 of 4\)\s*An even share\s*50%$/,
  );
  await page.goto(profilePath(KABEEBLE, "defending"));
  await expect(share("ballWon")).toHaveText(
    /^Of the ball we won back\s*Kabeeble\s*50% \(2 of 4\)\s*An even share\s*50%$/,
  );
  await page.goto(profilePath(KABEEBLE, "passing"));
  await expect(share("ballLost")).toHaveText(
    /^Of the ball we lost\s*Kabeeble\s*75% \(3 of 4\)\s*An even share\s*50%$/,
  );
});

test("a Match a teammate dropped out of is left out of the shares of the team (CLUBS-103)", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  // Kabeeble has 3 of our 4 shots on target in a Match played out.
  const whole = bare(
    win({
      goalsFor: 3,
      goalsAgainst: 1,
      playedAt: new Date(Date.now() - 3_600_000),
    }),
  );
  playing(whole, OUR_CLUB_ID, KABEEBLE, { 214: 1, 217: 3 });
  playing(whole, OUR_CLUB_ID, TINBS, { 217: 1 });
  // In the next tinbs dropped out: EA kept nothing of theirs, so Kabeeble's
  // 5 are not 5 of the team's 5.
  const short = bare(win({ goalsFor: 2, goalsAgainst: 0 }));
  playing(short, OUR_CLUB_ID, KABEEBLE, { 214: 2, 217: 5 });
  Object.assign(short.match.players[OUR_CLUB_ID][TINBS], DROPPED_OUT);
  await fakeEa.addMatch(whole);
  await fakeEa.addMatch(short);
  await triggerPoll();

  await page.goto(profilePath(KABEEBLE, "attacking"));
  const shares = section(page, "Share of the team");
  await expect(versusRow(shares, "goals")).toContainText("1 of 3");
  await expect(versusRow(shares, "shotsOnTarget")).toContainText(
    /75% \(3 of 4\)\s*An even share\s*50%/,
  );
});

test("a small gap is better or worse, a big one much better or much worse", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  const match = bare(win());
  // Kabeeble: 5 interceptions to their midfielder's 4, and lost the ball 6 times to 3.
  playing(match, OUR_CLUB_ID, KABEEBLE, { 6: 5, 106: 6 });
  opposing(match, { 6: 4, 106: 3 });
  await fakeEa.addMatch(match);
  await triggerPoll();

  await page.goto(PROFILE);
  await expect(
    versusRow(section(page, "What they add"), "interceptions").getByText(
      "Better",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(
    versusRow(section(page, "What they give away"), "ballLost").getByText(
      "Much worse",
      { exact: true },
    ),
  ).toBeVisible();
});

// CLUBS-105
test("what they add runs from their best to their worst, and what they give away from the costliest", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  const match = bare(win());
  // Beside their midfielder Kabeeble has twice the interceptions (6) and a
  // quarter more tackles won (0), the same through balls (152), a quarter
  // fewer fouls won (4) and a quarter of the shots on target (217). They
  // missed a quarter of the tackles (1) and lost the ball half as often
  // (106), but gave away half as many fouls again (2).
  playing(match, OUR_CLUB_ID, KABEEBLE, {
    6: 4,
    0: 5,
    152: 3,
    4: 3,
    217: 1,
    1: 1,
    106: 3,
    2: 3,
  });
  opposing(match, {
    6: 2,
    0: 4,
    152: 3,
    4: 4,
    217: 4,
    1: 4,
    106: 6,
    2: 2,
  });
  await fakeEa.addMatch(match);
  await triggerPoll();

  await page.goto(PROFILE);
  const order = (name: string) =>
    section(page, name)
      .locator("[data-versus]")
      .evaluateAll((rows) =>
        rows.map((row) => row.getAttribute("data-versus")),
      );
  const words = (name: string) =>
    section(page, name)
      .locator("[data-versus]")
      .evaluateAll((rows) =>
        rows.map(
          (row) =>
            /(Much better|Better|Level|Much worse|Worse)$/.exec(
              row.querySelector("p")?.textContent ?? "",
            )?.[0] ?? null,
        ),
      );

  // More is better: the furthest above their midfielder first, the furthest
  // below last, and the ones that are level in their usual order between.
  const adds = section(page, "What they add");
  await expect(adds).toContainText("More is better.");
  expect(await order("What they add")).toEqual([
    "interceptions",
    "tacklesWon",
    "goalInvolvements",
    "throughBalls",
    "defendersBeaten",
    "ballWon",
    "foulsWon",
    "shotsOnTarget",
  ]);
  expect(await words("What they add")).toEqual([
    "Much better",
    "Better",
    "Level",
    "Level",
    "Level",
    "Level",
    "Worse",
    "Much worse",
  ]);

  // Less is better: the furthest above their midfielder first (CLUBS-115).
  // Nobody was ever in or out of position, so that has nothing to sit beside
  // and is last.
  const costs = section(page, "What they give away");
  await expect(costs).toContainText("Less is better.");
  expect(await order("What they give away")).toEqual([
    "foulsConceded",
    "ballLostOwnThird",
    "passesFailed",
    "poorPassChoices",
    "yellowCards",
    "ballLost",
    "tacklesLost",
    "outOfPosition",
  ]);
  expect(await words("What they give away")).toEqual([
    "Much worse",
    "Level",
    "Level",
    "Level",
    "Level",
    "Much better",
    "Much better",
    null,
  ]);
  // It says so, and draws no bar: alone, one would always look full.
  const alone = versusRow(
    section(page, "What they give away"),
    "outOfPosition",
  );
  await expect(alone).toContainText(
    "No typical defensive midfielder to compare with",
  );
  expect(
    await alone
      .locator("[aria-hidden] > span")
      .evaluateAll((bars) => bars.map((bar) => bar.clientWidth)),
  ).toEqual([0]);
});

test("what they add and give away sits beside a typical opponent doing the same job", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  const match = bare(win());
  // Kabeeble, in defensive midfield: 4 interceptions, lost the ball 3 times.
  playing(match, OUR_CLUB_ID, KABEEBLE, { 6: 4, 106: 3, 217: 3, 218: 1 });
  // Their midfielder: 2 interceptions, lost it 6 times.
  opposing(match, { 6: 2, 106: 6 });
  await fakeEa.addMatch(match);
  await triggerPoll();

  await page.goto(PROFILE);
  const adds = section(page, "What they add");
  await expect(versusRow(adds, "interceptions")).toContainText(
    /Kabeeble\s*4\.00\s*Typical defensive midfielder\s*2\.00/,
  );
  // Twice a typical opponent's is much better, and says so.
  await expect(versusRow(adds, "interceptions")).toContainText("Much better");

  // Losing the ball half as often as they do is much better too.
  const costs = section(page, "What they give away");
  await expect(versusRow(costs, "ballLost")).toContainText(
    /Kabeeble\s*3\.00\s*Typical defensive midfielder\s*6\.00/,
  );
  await expect(versusRow(costs, "ballLost")).toContainText("Much better");

  // The rest of their game is on the other tabs, by part of the game.
  await page.goto(profilePath(KABEEBLE, "attacking"));
  await expect(
    versusRow(section(page, "Attacking"), "shotAccuracy"),
  ).toContainText("75%");
});

test("a profile says how they give the ball away", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  const match = bare(win());
  // Kabeeble: 16 of 20 short passes, 5 of 10 long and 1 of 2 crosses came
  // off; 6 of the failed ones went forward, 2 sideways; lost the ball 4 times.
  playing(match, OUR_CLUB_ID, KABEEBLE, {
    24: 16,
    25: 4,
    28: 5,
    29: 5,
    36: 1,
    37: 1,
    31: 6,
    35: 2,
    216: 12,
    105: 1,
    106: 3,
  });
  // Their midfielder: 17 of 20 short passes, 2 of 10 long.
  opposing(match, {
    24: 17,
    25: 3,
    28: 2,
    29: 8,
  });
  await fakeEa.addMatch(match);
  await triggerPoll();

  await page.goto(profilePath(KABEEBLE, "passing"));
  const giveaways = section(page, "How they give the ball away");
  await expect(
    giveaways.getByRole("img", {
      name: "Passes that went astray, by kind: Short passes 40%, Medium passes 0%, Long passes 50%, Crosses 10%",
    }),
  ).toBeVisible();
  await expect(
    giveaways.getByRole("img", {
      name: "Passes that went astray, by direction: Forward 75%, Sideways 25%, Backward 0%",
    }),
  ).toBeVisible();
  // 12 passes went astray and they lost it on the ball 4 times.
  await expect(
    giveaways.getByRole("img", {
      name: "Every time they gave it away: Passes astray 75%, Lost on the ball 25%",
    }),
  ).toBeVisible();
  await expect(
    giveaways.getByRole("img", {
      name: "Where they lose it on the ball: Our third 25%, Middle third 75%, Their third 0%",
    }),
  ).toBeVisible();
  await expect(
    versusRow(section(page, "How it goes"), "ballLost"),
  ).toContainText(/Lost on the ball.*Kabeeble\s*4\.00/);

  // Each kind of pass tried often enough, beside a typical opponent.
  const cameOff = section(page, "Passes that came off");
  await expect(versusRow(cameOff, "short")).toContainText(
    /Short passes.*Kabeeble\s*80%\s*Typical defensive midfielder\s*85%/,
  );
  await expect(
    versusRow(cameOff, "short").getByText("Worse", { exact: true }),
  ).toBeVisible();
  await expect(versusRow(cameOff, "long")).toContainText("Much better");
  // Two crosses are too few to judge.
  await expect(versusRow(cameOff, "crosses")).toHaveCount(0);

  await expect(giveaways).toContainText(
    "Lost on the ball means tackled, or a dribble or touch gone wrong",
  );
});

test("a profile says what goes with winning", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  // 3 interceptions in each of 5 Wins, none in 5 defeats.
  for (let i = 0; i < 5; i++) {
    await fakeEa.addMatch(
      playing(bare(win()), OUR_CLUB_ID, KABEEBLE, { 6: 3, 215: 20 }),
    );
    await fakeEa.addMatch(
      playing(bare(loss()), OUR_CLUB_ID, KABEEBLE, { 215: 20, 216: 6 }),
    );
  }
  await triggerPoll();

  await page.goto(PROFILE);
  const movers = section(page, "When we win");
  await expect(movers).toContainText("over 10 matches. A pattern, not proof.");
  await expect(
    movers.getByRole("listitem").filter({ hasText: "3 or more interceptions" }),
  ).toHaveText(
    /Small sample\s*When they do\s*100% of 5\s*When they don't\s*0% of 5$/,
  );
  await expect(
    movers
      .getByRole("listitem")
      .filter({ hasText: "6 or more passes gone astray" }),
  ).toHaveText(/When they do\s*0% of 5\s*When they don't\s*100% of 5$/);
});

test("a profile with no detailed stats says so", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  await fakeEa.addMatch(bare(win()));
  await triggerPoll();

  for (const tab of [
    "overview",
    "attacking",
    "passing",
    "defending",
  ] as const) {
    await page.goto(profilePath(KABEEBLE, tab));
    await expect(
      page.getByText("No detailed stats in these matches"),
      tab,
    ).toBeVisible();
    await expect(page.locator("[data-versus]")).toHaveCount(0);
  }
});

test("the Squad table shows one part of the game at a time", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  // Two Matches: one yellow card that EA counts three times over, then two
  // yellows and the red they add up to.
  await fakeEa.addMatch(
    playing(bare(win()), OUR_CLUB_ID, KABEEBLE, { 95: 2, 213: 1, 2: 1 }),
  );
  await fakeEa.addMatch(
    playing(
      bare(win()),
      OUR_CLUB_ID,
      KABEEBLE,
      { 95: 2, 3: 2 },
      {
        redcards: "1",
      },
    ),
  );
  await triggerPoll();

  await page.goto("/squad");
  const views = page.getByRole("group", { name: "Stats to show" });
  await expect(views.getByRole("button", { name: "Overview" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(
    jobTable(page).getByRole("columnheader", { name: "G+A", exact: true }),
  ).toBeVisible();

  await views.getByRole("button", { name: "Discipline" }).click();
  await expect(page).toHaveURL(/[?&]view=discipline/);
  await expect(
    jobTable(page).getByRole("columnheader", { name: "G+A", exact: true }),
  ).toHaveCount(0);
  // 3 yellows, 3 fouls and a red in 180 minutes.
  await expect(
    await memberCell(jobTable(page), "Kabeeble", "Yellow/90"),
  ).toHaveText("1.50");
  await expect(
    await memberCell(jobTable(page), "Kabeeble", "Fouls/90"),
  ).toHaveText("1.50");
  await expect(
    await memberCell(jobTable(page), "Kabeeble", "Red/90"),
  ).toHaveText("0.50");
  await expect(
    await memberCell(jobTable(page), "Kabeeble", "Played"),
  ).toHaveText("2");
  // A teammate with no detailed stats shows a dash, not a zero.
  await expect(
    await memberCell(
      jobTable(page, "attacking-midfield"),
      "tinbs_irl",
      "Yellow/90",
    ),
  ).toHaveText("–");
  // The key under the table says what each header means.
  await expect(
    page.getByText("Yellow cards per 90 minutes. Lower is better"),
  ).toBeVisible();

  // Compare ticks survive a change of view.
  await overallTable(page)
    .getByRole("checkbox", { name: "Compare Kabeeble" })
    .check();
  await views.getByRole("button", { name: "Defending" }).click();
  await expect(
    overallTable(page).getByRole("checkbox", { name: "Compare Kabeeble" }),
  ).toBeChecked();

  // The view is part of the address, so a link opens on it.
  await page.goto("/squad?view=passing");
  await expect(views.getByRole("button", { name: "Passing" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(
    jobTable(page).getByRole("columnheader", {
      name: "Passes/90",
      exact: true,
    }),
  ).toBeVisible();
});

test("EA totals have no views, since EA's own totals have none of this", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  await fakeEa.addMatch(win());
  await triggerPoll();

  await page.goto("/squad?source=ea&view=passing");
  await expect(page.getByRole("group", { name: "Stats to show" })).toHaveCount(
    0,
  );
  await expect(
    overallTable(page).getByRole("columnheader", { name: "G+A", exact: true }),
  ).toBeVisible();
});

test.describe("on a 375px phone", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("the profile and every Squad view fit the screen", async ({
    page,
    fakeEa,
    triggerPoll,
  }) => {
    // The recorded Match Events, as EA sent them.
    for (let i = 0; i < 5; i++) {
      await fakeEa.addMatch(win());
      await fakeEa.addMatch(loss());
    }
    await triggerPoll();

    const fits = () =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      );
    for (const tab of [
      "overview",
      "attacking",
      "passing",
      "defending",
    ] as const) {
      await page.goto(profilePath(KABEEBLE, tab));
      await expect(page.locator("[data-versus]").first()).toBeVisible();
      expect(await fits(), tab).toBe(true);
    }

    for (const view of ["attacking", "passing", "onTheBall", "defending"]) {
      await page.goto(`/squad?view=${view}`);
      await expect(jobTable(page)).toBeVisible();
      expect(await fits(), view).toBe(true);
    }
  });
});

test("no page sends a player's raw Match Events to the browser", async ({
  request,
  fakeEa,
  triggerPoll,
  db,
}) => {
  // A count no figure on any page could show by chance.
  const marker = "987654";
  const added = playing(win(), OUR_CLUB_ID, KABEEBLE, { 999: Number(marker) });
  await fakeEa.addMatch(added);
  await triggerPoll();
  const stored = await db.rows<{ events: string | null }>("appearances");
  expect(stored.some((a) => a.events?.includes(marker))).toBe(true);

  for (const path of [
    "/",
    "/squad",
    "/squad?view=passing",
    PROFILE,
    `/matches/${added.match.matchId}`,
    "/analysis",
    `/compare?players=${KABEEBLE},${TINBS}`,
  ]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    expect(await response.text(), path).not.toContain(marker);
  }
});
