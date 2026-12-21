/**
 * CLUBS-107: every match is judged by the job a squad member did in it (up
 * front, attacking midfield, deep midfield, defence or in goal), beside
 * others doing the same job, with one overall line that adds everything up.
 */
// page.evaluate callbacks run in the browser, so they need DOM types.
/// <reference lib="dom" />
import type { Page } from "@playwright/test";

import type { AddMatchBody } from "./fake-ea/control.ts";
import {
  loss,
  OUR_CLUB_ID,
  win,
  withLineup,
} from "./support/match-builders.ts";
import {
  bare,
  type Events,
  OPPONENT_ID,
  playing,
  THEIR_MIDFIELDER,
} from "./support/match-events.ts";
import { record } from "./support/record.ts";
import { expect, test } from "./support/test.ts";

/** Squad Members that exist only in these specs. */
const MOVER = { id: "900000021", name: "Moved Mover" };
const PLAYMAKER = { id: "900000022", name: "Play Maker" };
const KEEPER = { id: "900000023", name: "Keeper Only" };

const HOUR = 60 * 60 * 1000;

/** EA's verdicts on passes and shots as Match Events, best first. */
function verdicts(
  best: number,
  good: number,
  none: number,
  poor: number,
): Events {
  return { 177: best, 176: good, 175: none, 182: poor };
}

/**
 * 18 Matches, oldest first. Mover: 12 up front (all Wins, a goal each, a good
 * or the best option with 20% of 100 choices), then 6 in deep midfield, Build
 * Type 8 (3 Wins and 3 defeats, 2 goals each, 40%). Playmaker: attacking
 * midfield, Build Type 9, in the first 12, deep midfield in the last 6.
 * Keeper is in goal in all 18. The opposing midfielder sits deep and takes a
 * good or the best option with 30% of 300 choices in each.
 */
function matches(): AddMatchBody[] {
  return Array.from({ length: 18 }, (_, i) => {
    const early = i < 12;
    const won = early || i % 2 === 0;
    const match = withLineup(
      bare(
        (won ? win : loss)({
          playedAt: new Date(Date.now() - (18 - i) * HOUR),
        }),
      ),
      [
        early
          ? { player: MOVER, pos: "forward", goals: 1 }
          : { player: MOVER, pos: "midfielder", buildType: 8, goals: 2 },
        { player: PLAYMAKER, pos: "midfielder", buildType: early ? 9 : 5 },
        { player: KEEPER, pos: "goalkeeper" },
      ],
    );
    playing(
      match,
      OUR_CLUB_ID,
      MOVER.id,
      early ? verdicts(10, 10, 60, 20) : verdicts(20, 20, 40, 20),
    );
    playing(match, OPPONENT_ID, THEIR_MIDFIELDER, verdicts(30, 60, 150, 60), {
      archetypeid: "6",
    });
    return match;
  });
}

test.beforeEach(async ({ fakeEa, triggerPoll }) => {
  // Only these Matches, so every total is exact.
  for (const variant of ["leagueMatch", "playoffMatch", "friendlyMatch"]) {
    await fakeEa.setPayload("clubs/matches", [], variant);
  }
  await record(fakeEa, triggerPoll, matches());
});

function jobChips(page: Page) {
  return page.getByRole("group", { name: "Job", exact: true });
}

/** Clicks a job chip, retrying a click that lands before hydration. */
async function pick(page: Page, name: string, expected: string | null) {
  await expect(async () => {
    await jobChips(page).getByRole("button", { name, exact: true }).click();
    await expect
      .poll(() => new URL(page.url()).searchParams.get("job"), {
        timeout: 1000,
      })
      .toBe(expected);
  }).toPass();
}

async function expectPicked(page: Page, name: string) {
  await expect(jobChips(page).locator("[aria-pressed=true]")).toHaveText(name);
}

function table(page: Page, name: string) {
  return page.getByRole("table", { name, exact: true });
}

/** The cell in `name`'s row and the column headed `header`. */
async function cell(
  page: Page,
  tableName: string,
  name: string | RegExp,
  header: string,
) {
  const headers = await table(page, tableName)
    .getByRole("columnheader")
    .allTextContents();
  const index = headers.findIndex((h) => h.trim() === header);
  expect(index, `column ${header}`).toBeGreaterThan(0);
  return table(page, tableName)
    .locator("tbody tr")
    .filter({ has: page.getByRole("rowheader", { name }) })
    .getByRole("cell")
    .nth(index - 1);
}

function tile(page: Page, region: string, label: string) {
  return page
    .getByRole("region", { name: region, exact: true })
    .locator("div")
    .filter({ has: page.getByText(label, { exact: true }) })
    .locator("dd")
    .first();
}

test("the Squad page adds everyone up once, then lists them in every job they did", async ({
  page,
}) => {
  await page.goto("/squad");

  const overall = "Squad members";
  await expect(await cell(page, overall, /Moved Mover/, "Played")).toHaveText(
    "18",
  );
  await expect(await cell(page, overall, /Moved Mover/, "G")).toHaveText("24");
  await expect(await cell(page, overall, /Moved Mover/, "Jobs")).toHaveText(
    "Up front 12 · Deep midfield 6",
  );
  await expect(await cell(page, overall, /Play Maker/, "Jobs")).toHaveText(
    "Attacking midfield 12 · Deep midfield 6",
  );

  await expect(page.getByRole("heading", { level: 3 })).toHaveText([
    "Up front",
    "Attacking midfield",
    "Deep midfield",
    "In goal",
  ]);
  const upFront = "Squad members up front";
  await expect(await cell(page, upFront, /Moved Mover/, "Played")).toHaveText(
    "12",
  );
  await expect(await cell(page, upFront, /Moved Mover/, "G")).toHaveText("12");
  await expect(table(page, upFront)).not.toContainText(PLAYMAKER.name);

  // Build type 8 sits deep, 9 attacks.
  const deep = table(page, "Squad members in deep midfield");
  await expect(deep.getByRole("rowheader")).toHaveCount(2);
  await expect(deep).toContainText("Small sample");
  await expect(
    table(page, "Squad members in attacking midfield").getByRole("rowheader"),
  ).toHaveText([/Play Maker/]);

  // A row opens the profile on that job.
  await deep.getByRole("link", { name: /Moved Mover/ }).click();
  await expect(page).toHaveURL(`/players/${MOVER.id}?job=deep-midfield`);
});

test("the stats to show apply to every job's table", async ({ page }) => {
  await page.goto("/squad?view=attacking");
  for (const name of [
    "up front",
    "in attacking midfield",
    "in deep midfield",
  ]) {
    await expect(
      table(page, `Squad members ${name}`).getByRole("columnheader", {
        name: "On tgt/90",
        exact: true,
      }),
    ).toBeVisible();
  }
  await expect(
    table(page, "Squad members").getByRole("columnheader", { name: "Jobs" }),
  ).toBeVisible();
});

test("a profile sets their jobs side by side under one overall line", async ({
  page,
}) => {
  await page.goto(`/players/${MOVER.id}`);

  await expect(tile(page, "Every match", "Played")).toHaveText("18");
  await expect(tile(page, "Every match", "Goals")).toHaveText("24");

  const jobs = "Job by job";
  await expect(table(page, jobs).getByRole("columnheader")).toHaveText([
    "Stat",
    "Up front",
    "Deep midfield",
  ]);
  await expect(await cell(page, jobs, "Played", "Up front")).toHaveText("12");
  await expect(await cell(page, jobs, "Played", "Deep midfield")).toHaveText(
    "6Small sample",
  );
  await expect(await cell(page, jobs, "Win %", "Up front")).toHaveText("100%");
  await expect(await cell(page, jobs, "Win %", "Deep midfield")).toHaveText(
    "50%",
  );
});

test("the rest of a profile is one job at a time, kept in the address", async ({
  page,
}) => {
  await page.goto(`/players/${MOVER.id}`);

  // What they have done most leads.
  await expect(jobChips(page).getByRole("button")).toHaveText([
    "Up front",
    "Deep midfield",
  ]);
  await expectPicked(page, "Up front");
  await expect(tile(page, "Tracked totals", "Appearances")).toHaveText("12");

  await pick(page, "Deep midfield", "deep-midfield");
  await expectPicked(page, "Deep midfield");
  await expect(tile(page, "Tracked totals", "Appearances")).toHaveText("6");
  await expect(
    page.getByText(
      "Everything from here on is their 6 matches in deep midfield.",
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Choices on the ball" }),
  ).toContainText(/typical opposing deep midfielder/i);
  // The overall line never moves.
  await expect(tile(page, "Every match", "Played")).toHaveText("18");
  // Compare picks its own job: the two may not share this one.
  await expect(page.getByRole("link", { name: "Compare to…" })).toHaveAttribute(
    "href",
    `/compare?players=${MOVER.id}`,
  );

  // Back to the default: a clean address.
  await pick(page, "Up front", null);
  await expect(tile(page, "Tracked totals", "Appearances")).toHaveText("12");

  // A shared link to a job they never did shows the one they did most.
  await page.goto(`/players/${MOVER.id}?job=goalkeeper`);
  await expectPicked(page, "Up front");
});

test("someone with one job has nothing to pick and no side-by-side table", async ({
  page,
}) => {
  await page.goto(`/players/${KEEPER.id}`);
  await expect(tile(page, "Tracked totals", "Appearances")).toHaveText("18");
  await expect(jobChips(page)).toHaveCount(0);
  await expect(table(page, "Job by job")).toHaveCount(0);
});

test("Compare sets two squad members side by side in a job both have done", async ({
  page,
}) => {
  await page.goto(`/compare?players=${MOVER.id},${PLAYMAKER.id}`);
  await expect(jobChips(page).getByRole("button")).toHaveText([
    "Deep midfield",
    "All jobs",
  ]);
  await expectPicked(page, "Deep midfield");
  await expect(
    page.getByText("Every match each played in deep midfield"),
  ).toBeVisible();

  await pick(page, "All jobs", "all");
  await expectPicked(page, "All jobs");
  await expect(
    page.getByText("Every match each played", { exact: true }),
  ).toBeVisible();

  // Two who never did the same job are compared over everything, and it says so.
  await page.goto(`/compare?players=${MOVER.id},${KEEPER.id}`);
  await expect(page.getByTestId("no-shared-job")).toBeVisible();
  await expect(jobChips(page)).toHaveCount(0);
});

test("Analysis judges each job on its own", async ({ page }) => {
  await page.goto("/analysis");

  const splits = "Squad Members in Wins against draws and defeats";
  await expect(
    await cell(page, splits, /Moved Mover\s*Deep midfield/, "Played W"),
  ).toHaveText("3");
  await expect(
    await cell(page, splits, /Moved Mover\s*Deep midfield/, "Played D/L"),
  ).toHaveText("3");
  await expect(
    await cell(page, splits, /Moved Mover\s*Up front/, "Played W"),
  ).toHaveText("12");

  // With and without someone is about the person, whatever they did.
  await expect(
    table(page, "With and without").getByRole("rowheader", {
      name: MOVER.name,
    }),
  ).toHaveCount(1);

  // Up front no opponent compares; in deep midfield the opposing one does.
  const mover = page
    .getByRole("region", { name: "Choices on the ball" })
    .getByRole("listitem")
    .filter({ hasText: MOVER.name });
  await expect(mover).toHaveCount(2);
  await expect(
    mover.filter({
      hasText:
        "40% good or best · 10 points above a typical opposing deep midfielder (30%)",
    }),
  ).toHaveCount(1);
});

test("old position links still open, on the default job", async ({ page }) => {
  for (const query of ["positions=all", "positions=forward", "pos=forward"]) {
    await page.goto(`/squad?${query}`);
    await expect(
      await cell(page, "Squad members", /Moved Mover/, "Played"),
    ).toHaveText("18");
    await page.goto(`/players/${MOVER.id}?${query}`);
    await expectPicked(page, "Up front");
  }
});

test("EA totals say they can't be split by job", async ({ page }) => {
  await page.goto("/squad?source=ea");
  await expect(
    page.getByText("they can't be split by job", { exact: false }),
  ).toBeVisible();
  await expect(jobChips(page)).toHaveCount(0);
});

test("a build type is stored with every Appearance, on both sides", async ({
  db,
}) => {
  const rows = await db.rows("appearances");
  const stored = (playerId: string) =>
    new Set(
      rows
        .filter((row) => row.player_id === playerId)
        .map((row) => row.build_type),
    );
  expect(stored(PLAYMAKER.id)).toEqual(new Set([9, 5]));
  expect(stored(THEIR_MIDFIELDER)).toEqual(new Set([6]));
});

test("the pages split by job fit a 375px phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  for (const path of [
    "/squad",
    `/players/${MOVER.id}`,
    `/players/${MOVER.id}?job=deep-midfield`,
    `/compare?players=${MOVER.id},${PLAYMAKER.id}`,
    "/analysis",
  ]) {
    await page.goto(path);
    await expect(page.locator("h1")).toBeVisible();
    const fits = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
    expect(fits, path).toBe(true);
  }
});
