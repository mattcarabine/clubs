import type { Locator, Page } from "@playwright/test";

import { JOB_WORDS, type Job } from "../../app/lib/domain.ts";
import { expect } from "./test.ts";

// The Squad page's tables (CLUBS-107): one line per Squad Member whatever the
// Job, then a table for each Job.

/** One line per Squad Member: all of them on Recorded, or EA's totals. */
export function overallTable(page: Page): Locator {
  return page.getByRole("table", { name: "Squad members", exact: true });
}

/** One Job's table. The recorded line-up's midfielder is a defensive one. */
export function jobTable(page: Page, job: Job = "defensive-midfield"): Locator {
  return page.getByRole("table", {
    name: `Squad members ${JOB_WORDS[job].where}`,
    exact: true,
  });
}

/** The row of any table whose row header matches `name`, e.g. a Squad Member's. */
export function memberRow(table: Locator, name: string | RegExp): Locator {
  return table.locator("tbody tr").filter({
    has: table.page().getByRole("rowheader", { name: new RegExp(name) }),
  });
}

/** That row's cell in the column with this header. */
export async function memberCell(
  table: Locator,
  name: string | RegExp,
  header: string,
): Promise<Locator> {
  const headers = await table.getByRole("columnheader").allTextContents();
  const index = headers.findIndex((h) => h.trim() === header);
  expect(index, `column ${header}`).toBeGreaterThan(0);
  // The first column is the row header, so data cells start one along.
  return memberRow(table, name)
    .getByRole("cell")
    .nth(index - 1);
}
