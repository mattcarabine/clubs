import type { Locator, Page } from "@playwright/test";

import type { ProfileTab } from "../../app/routes/player-profile/tabs.ts";

/** A Squad Member's profile on one of its tabs (CLUBS-115). */
export function profilePath(
  playerId: string,
  tab: ProfileTab = "overview",
  query = "",
): string {
  const params = new URLSearchParams(query);
  if (tab !== "overview") params.set("tab", tab);
  const search = params.toString();
  return `/players/${playerId}${search && `?${search}`}`;
}

/** The totals under the name: "2 matches, 1 goal, 0 assists, 0 times man of the match". */
export function totalsLine(page: Page): Locator {
  return page.locator("main header").getByText(/man of the match$/);
}

/** The job tiles, the one switch for what a profile counts. */
export function jobTiles(page: Page): Locator {
  return page.getByRole("group", { name: "Job", exact: true });
}

/** One figure's row in a list of them, e.g. beside a typical opponent. */
export function versusRow(scope: Locator, id: string): Locator {
  return scope.locator(`[data-versus="${id}"]`);
}
