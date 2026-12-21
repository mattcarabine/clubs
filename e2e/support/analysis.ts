/** What several specs read on the Analysis page. */
import type { Page } from "@playwright/test";

/** Our record over the filtered Matches, under the FilterBar. */
export function ourRecord(page: Page) {
  return page.getByRole("region", { name: "Our record" });
}

/** "Why we win, why we lose". */
export function whyWeWin(page: Page) {
  return page.getByRole("region", { name: "Why we win and lose" });
}

/** Unfolds the full table of stats under "Why we win, why we lose". */
export async function openEveryStat(page: Page) {
  await whyWeWin(page)
    .getByText("Every stat, wins vs draws and defeats")
    .click();
}
