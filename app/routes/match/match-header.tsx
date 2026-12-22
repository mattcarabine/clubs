/**
 * The top of a Match's page: the score at its biggest with the result in
 * words, who it was against and the headline, then what was expected before
 * kick-off and anything odd about how it ended.
 */
import type { ReactNode } from "react";

import {
  ClubCrest,
  EstimateTag,
  LondonTime,
  MoreLink,
  matchNote,
  OUTCOME_FILL,
  PageTitle,
} from "~/components";
import { OUTCOME_VERB } from "~/lib/domain";
import { formatOptional } from "~/lib/number-format";
import { opponentPath, sessionPath } from "~/lib/paths";
import { uncapitalise } from "~/lib/text";
import type { MatchDetail, MatchWinChance } from "~/stats";
import { type QuitBy, quitBy } from "~/stats/counted";
import {
  BIG_SHOULD_HAVE_WON_CHANCE,
  BIG_UPSET_WIN_CHANCE,
  billing,
  type Expectation,
  formatWinChance,
  SHOULD_HAVE_WON_CHANCE,
  UPSET_WIN_CHANCE,
} from "~/stats/win-chance";

export function MatchHeader({
  clubName,
  match,
  headline,
  sessionId,
  winChance,
}: {
  clubName: string;
  match: MatchDetail;
  /** The Match's headline (CLUBS-43), once written. */
  headline: string | null;
  sessionId: string | null;
  winChance: MatchWinChance | null;
}) {
  const { opponent, outcome } = match;
  const note = matchNote(match);
  return (
    <header className="mb-12">
      <section
        aria-label="Score"
        className="flex flex-col gap-x-8 gap-y-5 sm:flex-row sm:items-center"
      >
        <p
          data-testid="score"
          className={`clip-slant flex h-34 w-52 shrink-0 flex-col items-center justify-center border-b-[6px] font-semibold leading-tight [--slant:1rem] sm:h-44 sm:w-64 ${OUTCOME_FILL[outcome]}`}
        >
          <span className="font-display font-extrabold text-[4.5rem] leading-none sm:text-[6rem]">
            {`${match.goalsFor}–${match.goalsAgainst}`}
          </span>
          <span className="sm:text-lg">{OUTCOME_VERB[outcome]}</span>
        </p>
        <div className="min-w-0">
          <div className="flex items-center gap-4">
            <PageTitle>{`v ${opponent.name}`}</PageTitle>
            {opponent.crestUrl && (
              // Keyed by URL, so a crest that failed never hides the next one.
              <ClubCrest key={opponent.crestUrl} src={opponent.crestUrl} />
            )}
          </div>
          {headline && (
            <p className="mt-3 max-w-[40ch] text-ink-soft text-xl leading-snug sm:text-2xl">
              {headline}
            </p>
          )}
          <p className="mt-3 text-ink-muted">
            <LondonTime date={match.playedAt} format="moment" />
            {note && `, ${uncapitalise(note)}`}
          </p>
          <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-base">
            {sessionId && (
              <MoreLink to={sessionPath(sessionId)}>
                The rest of the session
              </MoreLink>
            )}
            <MoreLink to={opponentPath(opponent.clubId)}>
              {`Every match against ${opponent.name}`}
            </MoreLink>
          </div>
        </div>
      </section>
      <BeforeKickOff ratings={match.skillRatings} winChance={winChance} />
      {match.dnf && (
        <div className="mt-6">
          <RageQuitNote
            by={quitBy(match)}
            ours={clubName}
            theirs={opponent.name}
            awarded={match.awardedScore}
          />
        </div>
      )}
    </header>
  );
}

/**
 * How the two clubs compared: the Skill Ratings EA had for them and our Win
 * Chance before kick-off with its Billing, then the Upset when it was one.
 */
function BeforeKickOff({
  ratings,
  winChance,
}: {
  ratings: MatchDetail["skillRatings"];
  winChance: MatchWinChance | null;
}) {
  const hasRatings = ratings.ours !== null || ratings.opponent !== null;
  if (!hasRatings && !winChance) return null;
  return (
    <dl className="mt-8 flex flex-wrap gap-x-12 gap-y-4 border-shale-700 border-y py-4">
      {hasRatings && (
        <Fact label="Skill ratings">
          <strong>{formatOptional(ratings.ours)}</strong> us,{" "}
          <strong>{formatOptional(ratings.opponent)}</strong> them
        </Fact>
      )}
      {winChance && (
        <Fact label="Our chance of winning before kick-off">
          <strong>{formatWinChance(winChance.chance)}</strong>,{" "}
          {billing(winChance.chance)}
          {winChance.source === "estimate" && (
            <span className="ml-2">
              <EstimateTag />
            </span>
          )}
        </Fact>
      )}
      {winChance?.expectation && (
        <Fact label={upsetLabel(winChance.expectation)}>
          {upsetSentence(winChance.expectation)}
        </Fact>
      )}
    </dl>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-ink-muted text-sm">{label}</dt>
      <dd className="mt-0.5 [&_strong]:text-lg">{children}</dd>
    </div>
  );
}

/** An Upset in words: "Upset win", "Big upset win", "Should have won" or "Should really have won". */
function upsetLabel({ kind, big }: Expectation): string {
  if (kind === "upset-win") return big ? "Big upset win" : "Upset win";
  return big ? "Should really have won" : "Should have won";
}

/** Why a result counts as an Upset, naming the threshold it passed. */
function upsetSentence({ kind, big }: Expectation): string {
  if (kind === "upset-win") {
    const under = big ? BIG_UPSET_WIN_CHANCE : UPSET_WIN_CHANCE;
    return `A win from a win chance under ${formatWinChance(under)}.`;
  }
  const over = big ? BIG_SHOULD_HAVE_WON_CHANCE : SHOULD_HAVE_WON_CHANCE;
  return `No win from a win chance over ${formatWinChance(over)}.`;
}

/** Who rage quit and who EA gave the Match to; a level one names no side. */
function RageQuitNote({
  by,
  ours,
  theirs,
  awarded,
}: {
  by: QuitBy | null;
  ours: string;
  theirs: string;
  /** The score EA awarded, ours first, where it is not the real one. */
  awarded: readonly [number, number] | null;
}) {
  const [quitter, winner] = by === "us" ? [ours, theirs] : [theirs, ours];
  return (
    <aside
      aria-label="Rage quit"
      className="max-w-prose text-base text-ink-soft"
    >
      <p>
        {by ? (
          <>
            <strong className="text-ink">{quitter} rage quit</strong> before
            full time, so EA awarded the match to {winner}.
          </>
        ) : (
          <>
            <strong className="text-ink">Someone rage quit</strong> before full
            time, and EA left the match level.
          </>
        )}{" "}
        {awarded && (
          <>
            This is the score when they left. EA records it as {awarded[0]}-
            {awarded[1]}.{" "}
          </>
        )}
        It counts like any other match.
      </p>
    </aside>
  );
}
