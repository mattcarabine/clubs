import type { Locator, Page } from "@playwright/test";

/** Every Session on the home page, newest first: the lead one, then the earlier ones. */
export function matchList(page: Page): Locator {
  return page.locator('main section[aria-label*="ession, "]');
}

/** The lead Session on the unfiltered home page: "Last session" or "Tonight's session". */
export function leadSession(page: Page): Locator {
  return page
    .getByRole("main")
    .getByRole("region", { name: /^(Last|Tonight's) session, / });
}
