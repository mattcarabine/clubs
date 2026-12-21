/**
 * One Discord webhook call. Never throws: a failure comes back with its
 * reason, its status and, for a 429, how long Discord asked us to wait.
 */
import { errorMessage } from "~/lib/text";

export type WebhookResult =
  | { ok: true }
  | {
      ok: false;
      error: string;
      /** Discord's answer; missing when the call itself failed. */
      status?: number;
      retryAfterMs?: number;
    };

/** A file sent with a post, which the body refers to as `attachment://<name>`. */
export interface WebhookFile {
  name: string;
  content: Blob;
}

export async function postWebhook(
  url: string,
  body: unknown,
  timeoutMs: number,
  file?: WebhookFile,
): Promise<WebhookResult> {
  try {
    const target = new URL(url);
    // Without this Discord drops the components from a webhook's post.
    target.searchParams.set("with_components", "true");
    // Discord then answers once the post is saved, and says so when it isn't.
    target.searchParams.set("wait", "true");
    const res = await fetch(target, {
      method: "POST",
      ...payload(body, file),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.ok) {
      // The saved post, which nobody reads: let the connection go.
      res.body?.cancel().catch(() => {});
      return { ok: true };
    }
    const text = await res.text();
    return {
      ok: false,
      // Never the URL: it holds the webhook's token.
      error: `Discord answered ${res.status}: ${text.slice(0, 200)}`,
      status: res.status,
      ...(res.status === 429 && {
        retryAfterMs: retryAfterMs(text, res.headers.get("retry-after")),
      }),
    };
  } catch (error) {
    // A runtime error can quote the URL, which holds the webhook's token.
    return {
      ok: false,
      error: errorMessage(error).replaceAll(url, "[webhook]"),
    };
  }
}

/** The body as JSON, or as a form when a file goes with it. */
function payload(
  body: unknown,
  file: WebhookFile | undefined,
): Pick<RequestInit, "headers" | "body"> {
  const json = JSON.stringify(body);
  if (!file) {
    return { headers: { "content-type": "application/json" }, body: json };
  }
  const form = new FormData();
  form.set("payload_json", json);
  form.set("files[0]", file.content, file.name);
  return { body: form };
}

/**
 * The wait a 429 asks for: the body's `retry_after` (seconds, fractional),
 * else the `Retry-After` header, else none. Exported for unit tests.
 */
export function retryAfterMs(body: string, header: string | null): number {
  let seconds = Number(header);
  try {
    const parsed = JSON.parse(body) as { retry_after?: unknown };
    if (typeof parsed.retry_after === "number") seconds = parsed.retry_after;
  } catch {
    // Not JSON: fall back to the header.
  }
  return Number.isFinite(seconds) && seconds > 0
    ? Math.ceil(seconds * 1000)
    : 0;
}
