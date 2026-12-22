// page.evaluate callbacks run in the browser, so they need DOM types.
/// <reference lib="dom" />
import type { Locator } from "@playwright/test";

import { win } from "./support/match-builders.ts";
import { leadSession } from "./support/match-list.ts";
import { jobTable, overallTable } from "./support/squad-tables.ts";
import { expect, test } from "./support/test.ts";

// CLUBS-22: the Squad table, filter rail, time formats and linked rows.

const PHONE = { width: 375, height: 812 };

/** True when the element sits wholly inside its scroll container's visible box. */
async function fullyInView(cell: Locator): Promise<boolean> {
  return cell.evaluate((el) => {
    const scroller = el.closest("section");
    if (!scroller) return false;
    const box = el.getBoundingClientRect();
    const view = scroller.getBoundingClientRect();
    return box.left >= view.left && box.right <= view.right;
  });
}

test.describe("on a 375px phone", () => {
  test.use({ viewport: PHONE });

  test("a job table shows the name with G+A, MOTM and Rating without scrolling", async ({
    page,
    triggerPoll,
  }) => {
    await triggerPoll();
    await page.goto("/squad");

    const table = jobTable(page);
    // MOTM sits beside G+A (CLUBS-80); Form runs to the faded edge.
    for (const header of ["Squad member", "G+A", "MOTM", "Rating"]) {
      const cell = table.getByRole("columnheader", {
        name: header,
        exact: true,
      });
      expect(await fullyInView(cell), `${header} in view`).toBe(true);
    }
    // Every name fits beside them too.
    for (const name of await table.getByRole("rowheader").all()) {
      expect(await fullyInView(name)).toBe(true);
    }
  });

  test("the Squad table starts on the first screen", async ({
    page,
    triggerPoll,
  }) => {
    await triggerPoll();
    await page.goto("/squad");

    const box = await overallTable(page).boundingBox();
    expect(box?.y).toBeLessThan(PHONE.height);
  });

  test("the filter rail fades at the edge it scrolls toward", async ({
    page,
  }) => {
    // The Squad page's rail has the most chips, so it overflows a phone.
    await page.goto("/squad");
    const rail = page
      .getByRole("region", { name: "Stats filters" })
      .locator(".scroll-fade")
      .first();

    await expect(rail).toHaveAttribute("data-fade-end", "");
    await expect(rail).not.toHaveAttribute("data-fade-start", "");

    await rail.evaluate((el) => {
      el.scrollLeft = el.scrollWidth;
    });
    await expect(rail).toHaveAttribute("data-fade-start", "");
    await expect(rail).not.toHaveAttribute("data-fade-end", "");
  });
});

test("a session shows its day once, and each of the last session's Matches its time", async ({
  page,
  triggerPoll,
}) => {
  await triggerPoll();
  await page.goto("/");

  const day = /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d{1,2} [A-Z][a-z]{2}( \d{4})?$/;
  const lead = leadSession(page);
  await expect(lead.locator("time").first()).toHaveText(day);
  for (const time of await lead.getByRole("listitem").locator("time").all()) {
    await expect(time).toHaveText(/^\d{2}:\d{2}$/);
  }
  const earlier = page.getByRole("region", { name: /^Session, / });
  for (const session of await earlier.all()) {
    await expect(session.locator("time")).toHaveText(day);
  }
});

test("a Match is dated as a moment on its own page: weekday, day, month and 24-hour time", async ({
  page,
  triggerPoll,
}) => {
  await triggerPoll();
  await page.goto("/");
  await leadSession(page)
    .getByRole("listitem")
    .getByRole("link")
    .first()
    .click();

  await expect(
    page.getByRole("region", { name: "Score" }).locator("time"),
  ).toHaveText(
    /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d{1,2} [A-Z][a-z]{2}( \d{4})?, \d{2}:\d{2}$/,
  );
});

test("a click anywhere on an Opponent's row opens their page", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  // The table is for clubs met more than once.
  await fakeEa.addMatch(win());
  await fakeEa.addMatch(win());
  await triggerPoll();
  await page.goto("/opponents");

  const table = page.getByRole("table", {
    name: "Clubs we've met more than once",
  });
  const firstRow = table.locator("tbody tr").first();
  const name = await firstRow.getByRole("rowheader").innerText();
  const href = await firstRow.getByRole("link").getAttribute("href");

  // A stat cell, not the name's own link.
  await firstRow.getByRole("cell").first().click();
  await expect(page).toHaveURL(href ?? "");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    new RegExp(name, "i"),
  );
});
