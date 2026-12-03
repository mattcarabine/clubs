/**
 * CLUBS-104: the main position is where a squad member plays now (most of
 * their latest 10 Appearances), so a change of position shows at once, and
 * a profile can show one of their other positions.
 */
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
const ANCHOR = { id: "900000022", name: "Anchor Keeper" };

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
 * Mover's Matches, oldest first: 12 as a forward (all Wins, a goal each, a
 * good or the best option with 20% of 100 choices), then 6 as a midfielder
 * (3 Wins and 3 defeats, 2 goals each, 40% of 100). Anchor keeps goal in all
 * 18, and the opposing midfielder takes a good or the best option with 30%
 * of 300 choices in each.
 */
function movedMatches(): AddMatchBody[] {
  return Array.from({ length: 18 }, (_, i) => {
    const forward = i < 12;
    const won = forward || i % 2 === 0;
    const match = withLineup(
      bare(
        (won ? win : loss)({
          playedAt: new Date(Date.now() - (18 - i) * HOUR),
        }),
      ),
      [
        {
          player: MOVER,
          pos: forward ? "forward" : "midfielder",
          goals: forward ? 1 : 2,
        },
        { player: ANCHOR, pos: "goalkeeper" },
      ],
    );
    playing(
      match,
      OUR_CLUB_ID,
      MOVER.id,
      forward ? verdicts(10, 10, 60, 20) : verdicts(20, 20, 40, 20),
    );
    playing(match, OPPONENT_ID, THEIR_MIDFIELDER, verdicts(30, 60, 150, 60));
    return match;
  });
}

test.beforeEach(async ({ fakeEa, triggerPoll }) => {
  // Only these Matches, so every total is exact.
  for (const variant of ["leagueMatch", "playoffMatch", "friendlyMatch"]) {
    await fakeEa.setPayload("clubs/matches", [], variant);
  }
  await record(fakeEa, triggerPoll, movedMatches());
});

function positionChips(page: Page) {
  return page
    .getByRole("region", { name: "Stats filters" })
    .getByRole("group", { name: "Position", exact: true });
}

function chip(page: Page, name: string) {
  return positionChips(page).getByRole("button", { name, exact: true });
}

/** Clicks a position chip, retrying a click that lands before hydration. */
async function pick(page: Page, name: string, expected: string | null) {
  await expect(async () => {
    await chip(page, name).click();
    await expect
      .poll(() => new URL(page.url()).searchParams.get("positions"), {
        timeout: 1000,
      })
      .toBe(expected);
  }).toPass();
}

function appearancesTile(page: Page) {
  return page
    .getByRole("region", { name: "Tracked totals", exact: true })
    .locator("div")
    .filter({ has: page.getByText("Appearances", { exact: true }) })
    .locator("dd")
    .first();
}

function positionRow(page: Page, positionGroup: string) {
  return page
    .getByRole("table", { name: "By Position Group" })
    .locator("tbody tr")
    .filter({ hasText: positionGroup });
}

/** One Squad Member's cell in a table's column with this header. */
async function cell(page: Page, table: string, name: string, header: string) {
  const headers = await page
    .getByRole("table", { name: table })
    .getByRole("columnheader")
    .allTextContents();
  const index = headers.findIndex((h) => h.trim() === header);
  expect(index, `column ${header}`).toBeGreaterThan(0);
  return page
    .getByRole("table", { name: table })
    .locator("tbody tr")
    .filter({ has: page.getByRole("rowheader", { name: new RegExp(name) }) })
    .getByRole("cell")
    .nth(index - 1);
}

test("a profile counts the position they play now, not the one they played most", async ({
  page,
}) => {
  await page.goto(`/players/${MOVER.id}`);

  await expect(positionChips(page).getByRole("button")).toHaveText([
    "Midfielder",
    "Forward",
    "All positions",
  ]);
  await expect(chip(page, "Midfielder")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(appearancesTile(page)).toHaveText("6");
  await expect(page.getByTestId("position-note")).toHaveText(
    "Their 6 matches as a midfielder, where they play now.",
  );

  // The table marks where they play now, and highlights what is counted.
  await expect(positionRow(page, "Midfielder")).toContainText("Main");
  await expect(positionRow(page, "Midfielder")).toHaveAttribute(
    "data-highlighted",
    "true",
  );
  await expect(positionRow(page, "Forward")).not.toContainText("Main");
  await expect(
    page.getByRole("table", { name: "By Position Group" }),
  ).not.toContainText("Showing");
  await expect(positionRow(page, "Forward")).not.toHaveAttribute(
    "data-highlighted",
  );
  await expect(positionRow(page, "Forward").locator("td").first()).toHaveText(
    "12",
  );
});

test("a profile can show their old position, or every position", async ({
  page,
}) => {
  await page.goto(`/players/${MOVER.id}`);

  await pick(page, "Forward", "forward");
  await expect(chip(page, "Forward")).toHaveAttribute("aria-pressed", "true");
  await expect(chip(page, "Midfielder")).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await expect(appearancesTile(page)).toHaveText("12");
  await expect(page.getByTestId("position-note")).toHaveText(
    "Their 12 matches as a forward. They play as a midfielder now.",
  );
  await expect(positionRow(page, "Forward")).toHaveAttribute(
    "data-highlighted",
    "true",
  );
  // The highlight comes with a word, since "Main" is on another row.
  await expect(positionRow(page, "Forward")).toContainText("Showing");
  // Still marked as where they play now.
  await expect(positionRow(page, "Midfielder")).toContainText("Main");
  await expect(positionRow(page, "Midfielder")).not.toHaveAttribute(
    "data-highlighted",
  );

  await pick(page, "All positions", "all");
  await expect(chip(page, "All positions")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(appearancesTile(page)).toHaveText("18");
  await expect(page.getByTestId("position-note")).toHaveCount(0);

  // "Compare to…" leaves the picked position behind: Compare counts each
  // side where they play now.
  await pick(page, "Forward", "forward");
  await expect(page.getByRole("link", { name: "Compare to…" })).toHaveAttribute(
    "href",
    `/compare?players=${MOVER.id}`,
  );

  // Back to where they play now: a clean address.
  await pick(page, "Midfielder", null);
  await expect(appearancesTile(page)).toHaveText("6");
});

test("a shared link to a position they never played shows the main one", async ({
  page,
}) => {
  await page.goto(`/players/${MOVER.id}?positions=defender`);
  await expect(chip(page, "Midfielder")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(appearancesTile(page)).toHaveText("6");

  // A shared link to one they did play opens on it.
  await page.goto(`/players/${MOVER.id}?positions=forward`);
  await expect(chip(page, "Forward")).toHaveAttribute("aria-pressed", "true");
  await expect(appearancesTile(page)).toHaveText("12");
});

test("someone with one position has no position chips", async ({ page }) => {
  await page.goto(`/players/${ANCHOR.id}`);
  await expect(appearancesTile(page)).toHaveText("18");
  await expect(positionChips(page)).toHaveCount(0);
  await expect(page.getByTestId("position-note")).toHaveCount(0);
});

test("the Squad table counts the position they play now", async ({ page }) => {
  await page.goto("/squad");
  const row = page
    .getByRole("table", { name: "Squad Members" })
    .locator("tbody tr")
    .filter({ has: page.getByRole("rowheader", { name: /Moved Mover/ }) });
  await expect(row.getByRole("rowheader")).toContainText("MID");
  await expect(
    await cell(page, "Squad Members", MOVER.name, "Played"),
  ).toHaveText("6");
  await expect(await cell(page, "Squad Members", MOVER.name, "G")).toHaveText(
    "12",
  );

  // A position picked on a profile never narrows this table to it.
  await page.goto("/squad?positions=forward");
  await expect(
    await cell(page, "Squad Members", MOVER.name, "Played"),
  ).toHaveText("6");

  // With every position counted, they are still listed where they play now.
  await page.goto("/squad?positions=all");
  await expect(
    await cell(page, "Squad Members", MOVER.name, "Played"),
  ).toHaveText("18");
  await expect(row.getByRole("rowheader")).toContainText("MID");
});

test("Analysis judges them where they play now", async ({ page }) => {
  await page.goto("/analysis");

  const table = "Squad Members in Wins against draws and defeats";
  await expect(await cell(page, table, MOVER.name, "Played W")).toHaveText("3");
  await expect(await cell(page, table, MOVER.name, "Played D/L")).toHaveText(
    "3",
  );

  // Choices on the ball: their 6 Matches in midfield, beside opposing midfielders.
  const mover = page
    .getByRole("region", { name: "Choices on the ball" })
    .getByRole("listitem")
    .filter({ hasText: MOVER.name });
  await expect(mover).toContainText(
    "40% good or best · 10 points above a typical opposing midfielder (30%)",
  );
});
