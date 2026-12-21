import { Link } from "react-router";

import { OUTCOME_VERB, type Outcome } from "~/lib/domain";
import { matchPath } from "~/lib/paths";
import { uncapitalise } from "~/lib/text";
import { rageQuitLabel } from "~/stats/counted";
import type { MatchSummary } from "~/stats/matches";

import { LondonTime } from "./london-time";

/**
 * A score's fill: green for a Win and nothing else, with the other two told
 * apart by the rule along their foot. The word (Won, Drew, Lost) always goes
 * beside or inside it.
 */
const SCORE_FILL: Record<Outcome, string> = {
  W: "border-win bg-win text-shale-950",
  D: "border-draw bg-shale-800 text-ink",
  L: "border-loss bg-shale-800 text-ink",
};

/** What a result shows of its Match. */
type ResultMatch = Pick<
  MatchSummary,
  | "matchId"
  | "matchType"
  | "playedAt"
  | "opponent"
  | "goalsFor"
  | "goalsAgainst"
  | "outcome"
  | "dnf"
>;

type MatchResultProps = {
  match: ResultMatch;
  /** The Match's headline, once written (CLUBS-43). */
  headline?: string;
};

/**
 * What is unusual about a Match, or null: "Playoff", "They rage quit",
 * "Playoff, we rage quit". League Matches are the norm, so nothing says so.
 */
function matchNote(match: ResultMatch): string | null {
  const quit = rageQuitLabel(match);
  if (match.matchType !== "Playoff") return quit;
  return quit ? `Playoff, ${uncapitalise(quit)}` : "Playoff";
}

/**
 * One Match of the lead Session, linking to its page: a slanted score with
 * the result in words, then the Opponent, the headline and the time. Across
 * the page from `lg`, inside a `MatchBlocks`; a row on anything narrower.
 */
function MatchBlock({ match, headline }: MatchResultProps) {
  const note = matchNote(match);
  return (
    <Link
      to={matchPath(match.matchId)}
      className="group flex items-center gap-3.5 border-shale-700 border-t py-3 lg:block lg:border-t-0 lg:py-0"
    >
      <span
        className={`clip-slant flex h-18 w-24 shrink-0 flex-col items-center justify-center border-b-[6px] font-semibold leading-tight transition-[filter] [--slant:0.5rem] group-hover:brightness-110 lg:h-34 lg:w-auto lg:[--slant:1rem] ${SCORE_FILL[match.outcome]}`}
      >
        <Score
          match={match}
          className="text-4xl lg:text-[4.5rem] lg:leading-none"
        />
        <span>{OUTCOME_VERB[match.outcome]}</span>
      </span>
      <span className="block min-w-0 lg:pt-3.5 lg:pr-5">
        <span className="wrap-anywhere block font-bold text-lg leading-snug group-hover:underline">
          {match.opponent.name}
        </span>
        {headline && (
          <span className="wrap-anywhere mt-0.5 block text-base text-ink-soft leading-snug">
            {headline}
          </span>
        )}
        <span className="mt-1 block text-ink-muted text-sm">
          <LondonTime date={match.playedAt} format="time" />
          {note && `, ${uncapitalise(note)}`}
        </span>
      </span>
    </Link>
  );
}

/** The most score blocks that fit side by side at a readable size. */
const MAX_BLOCKS_PER_ROW = 7;

/** The lead Session's Matches, in the order given, as big slanted scores. */
export function MatchBlocks({
  matches,
  headlines,
}: {
  matches: readonly ResultMatch[];
  /** Each Match's headline by Match ID, once written. */
  headlines: Record<string, string>;
}) {
  // A long Session splits into even rows, not one full row and a leftover.
  const rows = Math.ceil(matches.length / MAX_BLOCKS_PER_ROW);
  const columns = Math.ceil(matches.length / rows);
  return (
    <ol
      className="lg:grid lg:gap-y-8"
      style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 15rem))` }}
    >
      {matches.map((match) => (
        // Pulled together so the slants run parallel, a thin seam apart.
        <li key={match.matchId} className="min-w-0 lg:-mr-2 lg:last:mr-0">
          <MatchBlock match={match} headline={headlines[match.matchId]} />
        </li>
      ))}
    </ol>
  );
}

/**
 * One Match in a list, linking to its page: a small score, the result in
 * words, the Opponent and the headline, with anything unusual after it.
 */
export function MatchRow({ match, headline }: MatchResultProps) {
  const note = matchNote(match);
  return (
    <Link
      to={matchPath(match.matchId)}
      className="group flex gap-x-3.5 py-2.5 sm:items-center"
    >
      <span className="flex w-19 shrink-0 flex-col items-center gap-x-3.5 sm:w-31 sm:flex-row">
        <span
          className={`flex h-9 w-full items-center justify-center border-b-[3px] sm:w-19 sm:shrink-0 ${SCORE_FILL[match.outcome]}`}
        >
          <Score match={match} className="text-2xl" />
        </span>
        <span className="text-ink-soft text-sm">
          {OUTCOME_VERB[match.outcome]}
        </span>
      </span>
      <span className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-x-3.5">
        <span className="wrap-anywhere block font-semibold leading-snug group-hover:underline sm:w-40 sm:shrink-0">
          {match.opponent.name}
        </span>
        <span className="wrap-anywhere block min-w-0 text-base text-ink-soft leading-snug">
          {headline}{" "}
          {note && (
            <span className="block whitespace-nowrap text-ink-muted sm:inline">
              {note}
            </span>
          )}
        </span>
      </span>
    </Link>
  );
}

function Score({
  match,
  className,
}: {
  match: Pick<ResultMatch, "goalsFor" | "goalsAgainst">;
  className: string;
}) {
  return (
    <span
      className={`font-display font-extrabold leading-none ${className}`}
    >{`${match.goalsFor}–${match.goalsAgainst}`}</span>
  );
}
