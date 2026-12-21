/**
 * Draws a page of HTML as a PNG with Cloudflare's Browser Run
 * (docs/adr/0010). The free plan gives 10 minutes of browser time a day and
 * a picture takes a few seconds, so only the scheduled handler draws, once
 * per Session, never a request.
 */
import { errorMessage } from "~/lib/text";

/** How long the page may take to load its fonts and lay itself out. */
const PAGE_TIMEOUT_MS = 15_000;
/** How long the whole call may take, a browser starting up included. */
const DRAW_TIMEOUT_MS = 40_000;

export type Picture = { ok: true; png: Blob } | { ok: false; error: string };

/**
 * The page as a PNG at twice its size, taken once `ready` (a CSS selector)
 * matches. Never throws: a picture that can't be drawn comes back with its
 * reason.
 */
export async function drawPicture(
  browser: BrowserRun,
  html: string,
  size: { width: number; height: number },
  ready: string,
): Promise<Picture> {
  try {
    return await withTimeout(screenshot(browser, html, size, ready));
  } catch (error) {
    return { ok: false, error: `Browser Run failed: ${errorMessage(error)}` };
  }
}

async function screenshot(
  browser: BrowserRun,
  html: string,
  size: { width: number; height: number },
  ready: string,
): Promise<Picture> {
  const res = await browser.quickAction("screenshot", {
    html,
    viewport: { ...size, deviceScaleFactor: 2 },
    gotoOptions: { timeout: PAGE_TIMEOUT_MS },
    waitForSelector: { selector: ready, timeout: PAGE_TIMEOUT_MS },
    screenshotOptions: { type: "png" },
  });
  if (res.ok) return { ok: true, png: await res.blob() };
  const reason = (await res.text()).slice(0, 200);
  return { ok: false, error: `Browser Run answered ${res.status}: ${reason}` };
}

/** The binding takes no signal, so a call that hangs is abandoned instead. */
function withTimeout<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`no answer in ${DRAW_TIMEOUT_MS / 1000}s`)),
      DRAW_TIMEOUT_MS,
    );
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}
