/**
 * Matches, the home page (`/`, ADR 0008): every Match the filter selects, by
 * Session, a page of whole Sessions at a time (CLUBS-34). Unfiltered, the
 * first page opens on the last Session (CLUBS-114): how it went, every score
 * and who played well, with the earlier Sessions listed under it. While it is
 * open the page checks for a new Poll every minute (CLUBS-7), and reloads its
 * data only when one changed something (CLUBS-46).
 */
import { env } from "cloudflare:workers";
import type { ReactNode } from "react";
import { Link, useSearchParams } from "react-router";

import { latestWriteups } from "~/ai/writeups";
import {
  buttonClassName,
  EmptyState,
  FilterBar,
  LastUpdatedBadge,
  LondonTime,
  MatchBlocks,
  MatchRow,
  PageHeader,
  PageTitle,
  SectionHeading,
} from "~/components";
import { getDb } from "~/db/client";
import { formatLondonDate, formatLondonTimeSpan } from "~/lib/london-time";
import { formatCount } from "~/lib/number-format";
import { pageMeta } from "~/lib/page-meta";
import { parsePage, withPage } from "~/lib/pagination";
import { sessionPath } from "~/lib/paths";
import { afterFirstSentence, firstSentence } from "~/lib/text";
import { useLivePoll } from "~/lib/use-live-poll";
import {
  isDefaultStatsFilter,
  isTonight,
  type LeaderboardRow,
  listSessionPage,
  pollState,
  recordSentence,
  type SessionSummary,
  squadLeaderboard,
  statsFilterFromRequest,
} from "~/stats";

import type { Route } from "./+types/matches";
import { SessionPlayers } from "./matches-players";

/** A page holds whole Sessions until it has at least this many Matches. */
const PAGE_SIZE = 20;
/** How often an open Matches page checks for a new Poll. */
const REFRESH_CHECK_MS = 60_000;

export function meta({ location }: Route.MetaArgs) {
  return pageMeta({
    title: "A Bloo Bloo — Matches",
    description:
      "How the last session went, then every match before it, with scores and headlines.",
    path: location.pathname,
  });
}

export async function loader({ request }: Route.LoaderArgs) {
  const db = getDb(env.DB);
  // First, so the version it carries is never newer than the data below.
  const poll = await pollState(db);
  const filter = statsFilterFromRequest(request);
  const page = parsePage(new URL(request.url).searchParams);
  const { sessions, pages, total } = await listSessionPage(db, filter, {
    page,
    pageSize: PAGE_SIZE,
  });
  // The lead is "what just happened", so only the unfiltered first page has one.
  const last =
    page === 1 && isDefaultStatsFilter(filter) ? sessions[0] : undefined;
  const [recaps, headlines, players] = await Promise.all([
    latestWriteups(
      db,
      "session",
      sessions.map((s) => s.id),
    ),
    latestWriteups(
      db,
      "headline",
      sessions.flatMap((s) => s.matches.map((m) => m.matchId)),
    ),
    last
      ? squadLeaderboard(db, filter, {
          playedBetween: { start: last.start, end: last.end },
          includeFormer: true,
        })
      : [],
  ]);
  return {
    poll,
    lead: last
      ? {
          session: last,
          label: isTonight(last) ? "Tonight's session" : "Last session",
          story: afterFirstSentence(recaps.get(last.id)?.text ?? ""),
          players,
        }
      : null,
    filter,
    sessions: last ? sessions.slice(1) : sessions,
    // Only each recap's first sentence leaves the server.
    teasers: Object.fromEntries(
      [...recaps].map(([id, recap]) => [id, firstSentence(recap.text)]),
    ),
    headlines: Object.fromEntries(
      [...headlines].map(([id, headline]) => [id, headline.text]),
    ),
    page,
    pages,
    total,
  };
}

export default function Matches({ loaderData }: Route.ComponentProps) {
  const {
    poll,
    lead,
    filter,
    sessions,
    teasers,
    headlines,
    page,
    pages,
    total,
  } = loaderData;
  const { lastPoll } = useLivePoll(poll, REFRESH_CHECK_MS);
  const pageLink = usePageLink();
  const updated = lastPoll && <LastUpdatedBadge updatedAt={lastPoll} />;
  return (
    <>
      {lead ? (
        <LastSession
          {...lead}
          teaser={teasers[lead.session.id]}
          headlines={headlines}
          updated={updated}
        />
      ) : (
        <PageHeader
          title="Matches"
          subtitle={formatCount(total, "match", "matches")}
          aside={updated}
        />
      )}
      {/* One FilterBar in one place, so a change never costs it the focus. */}
      <div
        className={`flex flex-wrap items-center justify-between gap-x-6 gap-y-3 ${lead ? "mt-14 mb-5 lg:mt-18" : "mb-8"}`}
      >
        <h2 className={lead ? "font-bold text-2xl leading-tight" : "sr-only"}>
          {lead ? "Earlier sessions" : "Sessions"}
        </h2>
        <FilterBar filter={filter} className="" />
      </div>

      {total === 0 && (
        <EmptyState
          title="No matches"
          description="Nothing fits these filters. Try more match types or dates. New results show up here within a few minutes of full time."
        />
      )}
      {total > 0 && sessions.length === 0 && !lead && (
        <EmptyState
          title="No matches on this page"
          description="This page is past our first match."
          action={
            <Link to={pageLink(1)} className="text-sound-300 underline">
              Go to the newest matches
            </Link>
          }
        />
      )}
      {lead && pages === 1 && sessions.length === 0 && (
        <p className="text-ink-soft">This is the first one we have.</p>
      )}
      {sessions.map((session) => (
        <EarlierSession
          key={session.id}
          session={session}
          teaser={teasers[session.id]}
          headlines={headlines}
        />
      ))}

      {pages > 1 && <Pagination page={page} pages={pages} />}
    </>
  );
}

/** "Last session, Sun 20 Dec, 21:52–23:21": names a Session for screen readers. */
function sessionLabel(
  label: string,
  { start, end }: Pick<SessionSummary, "start" | "end">,
): string {
  return `${label}, ${formatLondonDate(start)}, ${formatLondonTimeSpan(start, end)}`;
}

/** The last Session: its record, its scores in order, its recap and who played. */
function LastSession({
  session,
  label,
  teaser,
  story,
  players,
  headlines,
  updated,
}: {
  session: SessionSummary;
  /** "Tonight's session" while it is, otherwise "Last session". */
  label: string;
  /** The recap's first sentence, once written. */
  teaser?: string;
  /** What the recap says next; empty until it is written. */
  story: string;
  players: LeaderboardRow[];
  headlines: Record<string, string>;
  updated: ReactNode;
}) {
  const more = (
    <SessionLink session={session} className="mt-4">
      {story ? "Read the full recap" : "More about this session"}
    </SessionLink>
  );
  return (
    <section aria-label={sessionLabel(label, session)}>
      <div className="mb-2 flex flex-wrap justify-between gap-x-6 text-ink-soft">
        <p className="text-lg">
          {label}, <LondonTime date={session.start} format="day" />
        </p>
        {updated}
      </div>
      <PageTitle>{recordSentence(session.record)}</PageTitle>
      {teaser && (
        <p className="mt-3 max-w-[60ch] text-ink-soft text-xl leading-snug lg:text-2xl">
          {teaser}
        </p>
      )}
      <div className="mt-6 lg:mt-8">
        <MatchBlocks matches={session.matches} headlines={headlines} />
      </div>
      <div className="mt-8 grid gap-x-18 gap-y-10 lg:mt-14 lg:grid-cols-2">
        <section aria-label="Who played well" className="min-w-0 lg:order-2">
          {players.length > 0 && (
            <>
              <SectionHeading title="Who played well" />
              <SessionPlayers players={players} />
            </>
          )}
          {!story && more}
        </section>
        {story && (
          <section aria-label="How it went" className="lg:order-1">
            <SectionHeading title="How it went" />
            <p className="max-w-[62ch] text-ink-soft leading-relaxed">
              {story}
            </p>
            {more}
          </section>
        )}
      </div>
    </section>
  );
}

/** A Session in the list: what it came to on the left, its Matches in order on the right. */
function EarlierSession({
  session,
  teaser,
  headlines,
}: {
  session: SessionSummary;
  /** The recap's first sentence, once written. */
  teaser?: string;
  /** Each Match's headline by Match ID, once written. */
  headlines: Record<string, string>;
}) {
  const { matches, matchCount } = session;
  return (
    <section
      aria-label={sessionLabel("Session", session)}
      className="grid gap-x-12 gap-y-3 border-shale-600 border-t py-7 lg:grid-cols-[17rem_minmax(0,1fr)]"
    >
      <div>
        <h3 className="font-bold text-xl leading-snug">
          <LondonTime date={session.start} format="day" />
          <span className="ml-2 font-normal text-base text-ink-muted">
            {formatLondonTimeSpan(session.start, session.end)}
          </span>
        </h3>
        <p className="mt-0.5 font-display font-extrabold text-3xl leading-tight">
          {recordSentence(session.record)}
        </p>
        {matches.length < matchCount && (
          <p className="text-base text-ink-muted">
            {matches.length} of {formatCount(matchCount, "match", "matches")}{" "}
            shown
          </p>
        )}
        {teaser && (
          <p className="mt-2 text-base text-ink-soft leading-snug">{teaser}</p>
        )}
        <SessionLink session={session} className="mt-2.5 text-base">
          {teaser ? "Read about this session" : "More about this session"}
        </SessionLink>
      </div>
      <ol className="min-w-0 divide-y divide-shale-700">
        {matches.map((match) => (
          <li key={match.matchId}>
            <MatchRow match={match} headline={headlines[match.matchId]} />
          </li>
        ))}
      </ol>
    </section>
  );
}

/** The link from a Session here to its own page. */
function SessionLink({
  session,
  className,
  children,
}: {
  session: SessionSummary;
  /** The space above it, and its size where it isn't the page's. */
  className: string;
  children: ReactNode;
}) {
  return (
    <Link
      to={sessionPath(session.id)}
      className={`inline-block font-semibold text-sound-300 hover:text-ink hover:underline ${className}`}
    >
      {children}
    </Link>
  );
}

/** Links to another page of the list, keeping the filter. */
function usePageLink() {
  const [params] = useSearchParams();
  return (page: number) => ({ search: withPage(params, page).toString() });
}

function Pagination({ page, pages }: { page: number; pages: number }) {
  const link = usePageLink();
  return (
    <nav
      aria-label="Pages"
      className="flex flex-wrap items-center gap-x-4 gap-y-3 border-shale-600 border-t pt-6"
    >
      {page > 1 && (
        <Link to={link(page - 1)} className={buttonClassName()} rel="prev">
          Newer sessions
        </Link>
      )}
      {page < pages && (
        <Link to={link(page + 1)} className={buttonClassName()} rel="next">
          Older sessions
        </Link>
      )}
      <p className="text-base text-ink-muted">
        Page {page} of {pages}
      </p>
    </nav>
  );
}
