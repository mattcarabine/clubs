import type { Locator } from "@playwright/test";

/** Both sides' figures in one row of a tale of the tape, left then right. */
export function tapeFigures(table: Locator, stat: string): Locator {
  return table
    .locator("tbody tr")
    .filter({
      has: table.page().getByRole("rowheader", { name: stat, exact: true }),
    })
    .locator("[data-figure]");
}
