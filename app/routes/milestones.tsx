/**
 * Milestones (`/milestones`, CLUBS-36, CLUBS-51, CLUBS-116): the club's
 * records up top (CLUBS-77), then its leaders (the honours beside graft and
 * discipline), then the landmarks, feats, streaks and records, newest first
 * and a page at a time, grouped by Session and then by Match, so each Match
 * shows once with its Milestones under it. Filter by kind with `?type=` and
 * to Our Club or one Squad Member with `?who=`; the two combine. Milestones
 * ignore the stats filter, like EA's totals, so there is no FilterBar.
 */
import { env } from "cloudflare:workers";
import { Link } from "react-router";

import {
  ClubLeaders,
  ClubRecords,
  chipClassName,
  EmptyState,
  LondonTime,
  MatchRow,
  MilestoneList,
  MoreLink,
  PageHeader,
  Pagination,
  ScrollRail,
  SectionHeading,
} from "~/components";
import { getDb } from "~/db/client";
import { formatLondonDate } from "~/lib/london-time";
import { pageMeta } from "~/lib/page-meta";
import { pageCount, parsePage } from "~/lib/pagination";
import { sessionPath } from "~/lib/paths";
import {
  countMilestones,
  getClubLeaders,
  getClubRecords,
  listMilestonePlayers,
  listMilestones,
  type MilestoneCategory,
  type MilestoneEntry,
  type MilestoneQuery,
} from "~/stats";

import type { Route } from "./+types/milestones";

/** How many Milestones a page of the feed has. */
const PAGE_SIZE = 30;

/** The `who` value for Our Club's Milestones. */
const CLUB = "club";

/** The `type` values, in chip order, with their labels. */
const TYPES: readonly { type: MilestoneCategory; label: string }[] = [
  { type: "landmark", label: "Landmarks" },
  { type: "feat", label: "Feats" },
  { type: "streak", label: "Streaks" },
  { type: "record", label: "Records" },
];

export function meta({ location }: Route.MetaArgs) {
  return pageMeta({
    title: "A Bloo Bloo — Milestones",
    description:
      "The club's records and leaders, then landmarks, standout performances, streaks and club records, session by session.",
    path: location.pathname,
  });
}

export async function loader({ request }: Route.LoaderArgs) {
  const db = getDb(env.DB);
  const params = new URL(request.url).searchParams;
  const who = params.get("who");
  const type = TYPES.find((t) => t.type === params.get("type"))?.type;
  const [players, leaders, records] = await Promise.all([
    listMilestonePlayers(db),
    getClubLeaders(db),
    getClubRecords(db),
  ]);
  let query: MilestoneQuery["who"];
  if (who === CLUB) query = CLUB;
  else if (players.some((p) => p.playerId === who)) {
    query = { playerId: who as string };
  }
  const page = parsePage(params);
  const [milestones, total] = await Promise.all([
    listMilestones(db, env.EA_CLUB_NAME, {
      who: query,
      category: type,
      limit: PAGE_SIZE,
      offset: (page - 1) * PAGE_SIZE,
    }),
    countMilestones(db, { who: query, category: type }),
  ]);
  return {
    leaders,
    records,
    players,
    selected: { who: query === undefined ? null : who, type: type ?? null },
    milestones,
    page,
    pages: pageCount(total, PAGE_SIZE),
  };
}

export default function Milestones({ loaderData }: Route.ComponentProps) {
  const { leaders, records, players, selected, milestones, page, pages } =
    loaderData;
  const filtered = selected.who !== null || selected.type !== null;
  const href = (change: Partial<typeof selected>) =>
    filterHref({ ...selected, ...change });
  return (
    <>
      <PageHeader
        title="Milestones"
        subtitle="The club's records, who leads what, and every landmark as it happened."
      />
      <div className="grid grid-cols-1 gap-12">
        <ClubRecords
          records={records}
          subtitle="Our best and worst since this site started keeping count."
        />
        <div className="grid grid-cols-1 gap-x-12 gap-y-10 lg:grid-cols-2">
          <ClubLeaders
            boards={leaders.filter((b) => b.group === "honours")}
            subtitle="EA's career totals, with perfect ratings from the matches on this site."
          />
          <ClubLeaders
            title="Graft and discipline"
            boards={leaders.filter((b) => b.group === "graft")}
            subtitle="From the matches on this site."
          />
        </div>
        <section aria-label="Every milestone">
          <SectionHeading
            title="Every milestone"
            subtitle="Newest first. Runs and records count from when this site started."
          />
          <div className="my-5 flex flex-col gap-3 lg:flex-row lg:gap-8">
            <FilterLinks
              label="Type"
              options={[
                {
                  key: "all",
                  label: "All",
                  to: href({ type: null }),
                  on: !selected.type,
                },
                ...TYPES.map(({ type, label }) => ({
                  key: type,
                  label,
                  to: href({ type }),
                  on: selected.type === type,
                })),
              ]}
            />
            <FilterLinks
              label="Who"
              options={[
                {
                  key: "all",
                  label: "Everyone",
                  to: href({ who: null }),
                  on: !selected.who,
                },
                {
                  key: CLUB,
                  label: "The club",
                  to: href({ who: CLUB }),
                  on: selected.who === CLUB,
                },
                ...players.map((p) => ({
                  key: p.playerId,
                  label: p.name,
                  to: href({ who: p.playerId }),
                  on: selected.who === p.playerId,
                })),
              ]}
            />
          </div>
          {milestones.length === 0 && (
            <NoMilestones filtered={filtered} page={page} />
          )}
          {groupMilestones(milestones).map((session) => (
            <SessionMilestones key={session.sessionId} session={session} />
          ))}
          <Pagination page={page} pages={pages} noun="milestones" />
        </section>
      </div>
    </>
  );
}

function NoMilestones({ filtered, page }: { filtered: boolean; page: number }) {
  if (page > 1) {
    return (
      <EmptyState
        title="No milestones on this page"
        description="This page is past our first milestone."
      />
    );
  }
  if (filtered) {
    return (
      <EmptyState
        title="No milestones match"
        description="Nothing of this type for them yet. Pick All and Everyone to see the lot."
      />
    );
  }
  return (
    <EmptyState
      title="No milestones yet"
      description="A 50th goal, a 100th win, a hat-trick or a club record shows up here within a few minutes of full time."
    />
  );
}

/** `?type=&who=` for a filter choice, leaving out what is unset. */
function filterHref({
  who,
  type,
}: {
  who: string | null;
  type: MilestoneCategory | null;
}): string {
  const params = new URLSearchParams();
  if (type) params.set("type", type);
  if (who) params.set("who", who);
  return `?${params}`;
}

function FilterLinks({
  label,
  options,
}: {
  label: string;
  options: { key: string; label: string; to: string; on: boolean }[];
}) {
  return (
    <nav aria-label={label} className="min-w-0">
      <p className="mb-1.5 text-ink-muted text-sm">{label}</p>
      <ScrollRail className="pb-1">
        <div className="flex gap-1 sm:flex-wrap">
          {options.map((option) => (
            <Link
              key={option.key}
              to={option.to}
              aria-current={option.on ? "page" : undefined}
              className={`${chipClassName(option.on)} inline-flex items-center`}
            >
              {option.label}
            </Link>
          ))}
        </div>
      </ScrollRail>
    </nav>
  );
}

interface MatchGroup {
  match: MilestoneEntry["match"];
  milestones: MilestoneEntry[];
}

interface SessionGroup {
  sessionId: string;
  day: Date;
  matches: MatchGroup[];
}

/**
 * Milestones grouped by Session and then by Match, keeping their newest-first
 * order, so each Match appears once.
 */
function groupMilestones(
  milestones: readonly MilestoneEntry[],
): SessionGroup[] {
  const sessions = new Map<string, SessionGroup>();
  for (const m of milestones) {
    let session = sessions.get(m.sessionId);
    if (!session) {
      session = {
        sessionId: m.sessionId,
        day: m.achievedAt,
        matches: [],
      };
      sessions.set(m.sessionId, session);
    }
    let match = session.matches.find(
      (g) => g.match.matchId === m.match.matchId,
    );
    if (!match) {
      match = { match: m.match, milestones: [] };
      session.matches.push(match);
    }
    match.milestones.push(m);
  }
  return [...sessions.values()];
}

/** A Session's Milestones: when on the left, each Match with what happened in it on the right. */
function SessionMilestones({ session }: { session: SessionGroup }) {
  return (
    <section
      aria-label={`Session, ${formatLondonDate(session.day)}`}
      className="grid grid-cols-1 gap-x-12 gap-y-3 border-shale-600 border-t py-6 lg:grid-cols-[13rem_minmax(0,1fr)]"
    >
      <div>
        <h3 className="font-bold text-xl leading-snug">
          <LondonTime date={session.day} format="day" />
        </h3>
        <MoreLink
          to={sessionPath(session.sessionId)}
          className="mt-1 text-base"
        >
          More about this session
        </MoreLink>
      </div>
      <ul className="flex min-w-0 flex-col gap-4">
        {session.matches.map(({ match, milestones }) => (
          <li key={match.matchId}>
            <MatchRow match={match} />
            <div className="border-shale-700 border-l-2 pl-4">
              <MilestoneList milestones={milestones} showMatch={false} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
