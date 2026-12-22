/**
 * A Match: the score and what was expected, its report beside both clubs'
 * stats, what was different from our wins (CLUBS-27), its Milestones and the
 * line-ups.
 */
import { env } from "cloudflare:workers";
import { data } from "react-router";

import { latestWriteup } from "~/ai/writeups";
import {
  AiWriteup,
  BackLink,
  MilestoneList,
  RouteError,
  SectionHeading,
} from "~/components";
import { getDb } from "~/db/client";
import { pageMeta } from "~/lib/page-meta";
import {
  getDroppedPointsReasons,
  getMatch,
  getMatchWinChance,
  listMilestones,
  sessionOfMatch,
  summariseMatchSides,
} from "~/stats";
// meta() builds the preview, so import the pure helper directly to keep the
// query modules out of the client bundle.
import { matchPreview } from "~/stats/link-preview";

import type { Route } from "./+types/route";
import { DroppedPoints } from "./dropped-points";
import { Lineups } from "./lineups";
import { MatchHeader } from "./match-header";
import { MatchStats } from "./match-stats";

export function meta({ loaderData, location }: Route.MetaArgs) {
  if (!loaderData) {
    return pageMeta({
      title: "A Bloo Bloo — Match not found",
      description: "We have no match at this address.",
      path: location.pathname,
    });
  }
  const { clubName, match, ours, headline, report } = loaderData;
  return pageMeta({
    ...matchPreview(
      clubName,
      { ...match, ours },
      { headline, writeUp: report?.text },
    ),
    path: location.pathname,
    type: "article",
  });
}

export async function loader({ params }: Route.LoaderArgs) {
  const db = getDb(env.DB);
  const match = await getMatch(db, params.matchId);
  if (!match) throw data("Match not found", { status: 404 });
  const [droppedPoints, session, winChance, report, headline, milestones] =
    await Promise.all([
      getDroppedPointsReasons(db, match),
      sessionOfMatch(db, match.matchId),
      getMatchWinChance(db, match),
      latestWriteup(db, "match", match.matchId),
      latestWriteup(db, "headline", match.matchId),
      listMilestones(db, env.EA_CLUB_NAME, { matchIds: [match.matchId] }),
    ]);
  const ours = match.appearances.filter((a) => a.isOurClub);
  const theirs = match.appearances.filter((a) => !a.isOurClub);
  return {
    clubName: env.EA_CLUB_NAME,
    match,
    ours,
    theirs,
    droppedPoints,
    winChance,
    totals: summariseMatchSides(match.appearances),
    sessionId: session?.id ?? null,
    report,
    headline: headline?.text ?? null,
    milestones,
  };
}

export default function Match({ loaderData }: Route.ComponentProps) {
  const {
    clubName,
    match,
    ours,
    theirs,
    droppedPoints,
    winChance,
    totals,
    sessionId,
    report,
    headline,
    milestones,
  } = loaderData;
  const names = [clubName, match.opponent.name] as const;
  return (
    <>
      <BackLink to="/">All matches</BackLink>
      <MatchHeader
        clubName={clubName}
        match={match}
        headline={headline}
        sessionId={sessionId}
        winChance={winChance}
      />
      <div className="grid gap-x-12 gap-y-12 lg:grid-cols-3">
        {report && (
          <section aria-label="Match report" className="min-w-0 lg:col-span-2">
            <SectionHeading title="Match report" />
            <AiWriteup
              label="Match report"
              text={report.text}
              writtenAt={report.writtenAt}
            />
          </section>
        )}
        {/* Under the report on a phone, beside everything on a desktop. EA now
            and then sends a Match without the Opponent's players: no tape. */}
        {theirs.length > 0 && (
          <section
            aria-label="Match stats"
            className="min-w-0 lg:sticky lg:top-24 lg:col-start-3 lg:row-span-2 lg:row-start-1 lg:self-start"
          >
            <MatchStats
              names={names}
              totals={totals}
              ours={ours}
              theirs={theirs}
            />
          </section>
        )}
        <div className="flex min-w-0 flex-col gap-12 lg:col-span-2 lg:col-start-1">
          {droppedPoints && (
            <DroppedPoints
              reasons={droppedPoints}
              names={{ ours: clubName, opponent: match.opponent.name }}
            />
          )}
          {milestones.length > 0 && (
            <section aria-label="Milestones">
              <SectionHeading title="Milestones" />
              <MilestoneList milestones={milestones} showMatch={false} />
            </section>
          )}
          <Lineups names={names} ours={ours} theirs={theirs} />
        </div>
      </div>
    </>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return (
    <RouteError
      error={error}
      subject="match"
      notFoundDescription="We have no match at this address. It may be from before this site started."
      back={{ to: "/", children: "All matches" }}
    />
  );
}
