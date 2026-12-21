import type { Job } from "./domain";

/** App URLs used from more than one page. */

/** A Squad Member's profile. */
export function playerPath(playerId: string): string {
  return `/players/${playerId}`;
}

/** The same profile, counting only one Job (`?job=`); null for whichever the page picks. */
export function playerJobPath(playerId: string, job: Job | null): string {
  const path = playerPath(playerId);
  return job === null ? path : `${path}?job=${job}`;
}

/** A Match's page. */
export function matchPath(matchId: string): string {
  return `/matches/${matchId}`;
}

/** The latest Poll's `PollState` as JSON (`app/routes/poll-state.ts`), for pages that refresh themselves. */
export const POLL_STATE_PATH = "/api/poll-state";

/**
 * A finished Season's review (CLUBS-45). Only the Discord post links here:
 * no page lists or links to Season Reviews.
 */
export function seasonReviewPath(number: number): string {
  return `/seasons/${number}/review`;
}

/** A Session's page, by its ID (its first Match's). */
export function sessionPath(sessionId: string): string {
  return `/sessions/${sessionId}`;
}
