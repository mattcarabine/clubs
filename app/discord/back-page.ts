/**
 * The back page (CLUBS-106): the picture on a Session's Discord post, laid
 * out as the back page of a tabloid the morning after. `backPage` picks what
 * goes on it and `backPageHtml` lays it out; Browser Run draws the HTML
 * (`picture.ts`, docs/adr/0010). Both pure, so they are unit tested.
 *
 * Discord shows a lone picture at most 550 pixels wide, half this page's
 * width, so nothing on it is set smaller than 20px.
 */
import { promptName } from "~/ai/sanitise";
import type { Outcome } from "~/lib/domain";
import {
  addCalendarDays,
  type CalendarDate,
  formatCalendarWeekday,
  londonDateKey,
} from "~/lib/london-time";
import { formatCount, formatDecimal } from "~/lib/number-format";
import { isPlayedAppearance, quitBy } from "~/stats/counted";
import type { MatchAppearance, MatchDetail } from "~/stats/matches";
import {
  type PerformerTotals,
  sessionLeadMatch,
  sessionTopPerformer,
} from "~/stats/sessions";
import type { RecordSummary } from "~/stats/summaries";

/** The page's size in CSS pixels; it is drawn at twice this. */
export const BACK_PAGE_SIZE = { width: 1100, height: 700 };

/** Results listed before the rest are counted ("…and 3 more"). */
export const MAX_RESULTS = 8;

export interface BackPageInput {
  /** The first kick-off. */
  start: Date;
  record: RecordSummary;
  /** Oldest first, with their line-ups. */
  matches: readonly MatchDetail[];
  players: readonly (PerformerTotals & { playerId: string })[];
  /** Each Match's headline (CLUBS-43), by Match ID. */
  headlines: ReadonlyMap<string, string>;
  /** The words written with the recap, where there are any. */
  splash: string | null;
  caption: string | null;
}

export interface BackPage {
  /** "Monday 21 December": the morning after the Session began. */
  date: string;
  /** "Won 2 · Drawn 1 · Lost 3". */
  record: string;
  splash: string;
  /** The lead Match's score, ours first. */
  score: string;
  caption: string;
  star: Star | null;
  results: {
    outcome: Outcome;
    opponent: string;
    score: string;
    /** "quit" (beside the Opponent's name) or "we quit": the score may not match the result. */
    quit: string | null;
  }[];
  /** Matches left off the list of results. */
  more: number;
}

interface Star {
  name: string;
  /** Their best rating of the Session: "8.8", or "10/10". */
  rating: string | null;
  /** What they did in that Match: "2 goals, 1 assist against Nanas FTW". */
  line: string;
}

/** The splash when none was written, e.g. the recap's call failed. */
const PLAIN_SPLASH: Record<Outcome, string> = {
  W: "Get in!",
  D: "All square!",
  L: "Beaten!",
};

/** Kick-offs before this hour belong to the night before, so to that morning's paper. */
const MORNING_HOUR = 6;

/** What goes on a Session's back page, or null for a Session with no Matches. */
export function backPage(input: BackPageInput): BackPage | null {
  const lead = sessionLeadMatch(input.matches);
  if (!lead) return null;
  // One line of the list goes to "…and N more" when they don't all fit.
  const listed =
    input.matches.length > MAX_RESULTS
      ? input.matches.slice(0, MAX_RESULTS - 1)
      : input.matches;
  return {
    date: formatCalendarWeekday(paperDate(input.start)),
    record: recordWords(input.record),
    splash: input.splash ?? PLAIN_SPLASH[lead.outcome],
    score: score(lead),
    caption:
      input.caption ?? input.headlines.get(lead.matchId) ?? plainCaption(lead),
    star: star(input),
    results: listed.map((match) => ({
      outcome: match.outcome,
      opponent: promptName(match.opponent.name),
      score: score(match),
      quit: quitTag(match),
    })),
    more: input.matches.length - listed.length,
  };
}

/** The morning after a night that began at `start`. */
function paperDate(start: Date): CalendarDate {
  const night = new Date(start.getTime() - MORNING_HOUR * 3_600_000);
  return addCalendarDays(londonDateKey(night), 1);
}

function quitTag(match: MatchDetail): string | null {
  if (!match.dnf) return null;
  return quitBy(match) === "us" ? "we quit" : "quit";
}

function score(match: MatchDetail): string {
  return `${match.goalsFor}–${match.goalsAgainst}`;
}

/** "Won 2 · Lost 3": only the results there were. */
function recordWords({ wins, draws, losses }: RecordSummary): string {
  return [
    wins > 0 && `Won ${wins}`,
    draws > 0 && `Drawn ${draws}`,
    losses > 0 && `Lost ${losses}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * "We lost 5–2 to BurgerFizzpopFC": the winner's goals first, as in a
 * headline. A Rage Quit says who quit instead, since the side given the
 * result may have been behind.
 */
function plainCaption(match: MatchDetail): string {
  const { goalsFor, goalsAgainst, outcome } = match;
  const opponent = promptName(match.opponent.name);
  const quitter = quitBy(match);
  if (quitter === "us") return `We quit against ${opponent}`;
  if (quitter === "opponent") return `${opponent} quit on us`;
  const goals = [goalsFor, goalsAgainst].sort((a, b) => b - a).join("–");
  if (outcome === "D") return `We drew ${goals} with ${opponent}`;
  return outcome === "W"
    ? `We beat ${opponent} ${goals}`
    : `We lost ${goals} to ${opponent}`;
}

/** The Session's top performer, by what they did in their best Match of it. */
function star({ players, matches }: BackPageInput): Star | null {
  const top = sessionTopPerformer(players);
  if (!top) return null;
  const [best] = matches
    .flatMap((match) =>
      match.appearances
        .filter(
          (a) =>
            a.isOurClub && a.playerId === top.playerId && isPlayedAppearance(a),
        )
        .map((appearance) => ({ match, appearance })),
    )
    .sort(
      (a, b) =>
        (b.appearance.rating ?? -1) - (a.appearance.rating ?? -1) ||
        contributions(b.appearance) - contributions(a.appearance) ||
        b.match.playedAt.getTime() - a.match.playedAt.getTime(),
    );
  if (!best) return null;
  const { rating } = best.appearance;
  return {
    name: promptName(top.name),
    rating:
      rating === null ? null : rating === 10 ? "10/10" : formatDecimal(rating),
    line: starLine(best.appearance, best.match),
  };
}

function contributions({ goals, assists }: MatchAppearance): number {
  return goals + assists;
}

function starLine(
  { goals, assists, manOfTheMatch }: MatchAppearance,
  match: MatchDetail,
): string {
  const did =
    [
      goals > 0 && formatCount(goals, "goal", "goals"),
      assists > 0 && formatCount(assists, "assist", "assists"),
    ]
      .filter(Boolean)
      .join(", ") || (manOfTheMatch ? "Man of the match" : "Our best player");
  const opponent = promptName(match.opponent.name);
  return quitBy(match) === "opponent"
    ? `${did} before ${opponent} quit`
    : `${did} against ${opponent}`;
}

/** What the picture says, for screen readers and while it loads. */
export function backPageAlt(page: BackPage): string {
  return [
    `The Bloo Print back page: “${page.splash}” ${page.score}. ${page.caption}.`,
    page.star &&
      `Star player: ${page.star.name}${page.star.rating ? ` (${page.star.rating})` : ""}, ${page.star.line}.`,
    `${page.record}.`,
  ]
    .filter(Boolean)
    .join(" ");
}

/** Text made inert in HTML. Names come from strangers on EA, the words from the model. */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Set on the body once the fonts are in and everything is sized: ready to draw. */
export const BACK_PAGE_READY = "body[data-ready]";

/** The page as one HTML document. Only its fonts come from elsewhere. */
export function backPageHtml(page: BackPage): string {
  const text = escapeHtml;
  const lines = page.results.length + (page.more > 0 ? 1 : 0);
  const results = page.results
    .map(
      (r) =>
        `<span class="name"><span>${text(r.opponent)}</span>${r.quit ? `<i>${text(r.quit)}</i>` : ""}</span><span class="${r.outcome}">${r.outcome} ${r.score}</span>`,
    )
    .join("");
  const starBox =
    page.star &&
    `<div class="star"><small>Star player</small><b><span id="star">${text(page.star.name)}</span><span>${text(page.star.rating ?? "")}</span></b><p>${text(page.star.line)}</p></div>`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>The Bloo Print</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Anton&family=Sofia+Sans:wght@600;700&display=block">
<style>${CSS}</style></head>
<body style="--lines:${lines}">
<header><b>The Bloo Print</b><span>${text(page.date)}</span><span>${text(page.record)}</span></header>
<h1><span id="splash">${text(page.splash)}</span></h1>
<main><div class="photo">${PITCH}<div class="score">${text(page.score)}</div><div class="caption" id="caption">${text(page.caption)}</div></div>
<div class="side">${starBox ?? ""}<div class="results">${results}${page.more > 0 ? `<span>…and ${page.more} more</span>` : ""}</div></div></main>
<script>${FIT}</script></body></html>`;
}

const CSS = `*{margin:0;box-sizing:border-box}
body{width:1100px;height:700px;overflow:hidden;padding:0 30px;background:#f4f2ea;color:#111;font-family:"Sofia Sans",sans-serif}
header{display:flex;align-items:center;justify-content:space-between;height:70px;border-bottom:5px solid #111;font-size:27px;font-weight:700}
header b,h1,.score,.star small,.star b{font-family:Anton,Impact,sans-serif;font-weight:400}
header b{background:#c8161d;color:#fff;font-size:44px;line-height:54px;padding:0 18px;text-transform:uppercase}
h1{height:206px;display:flex;align-items:center;justify-content:center;font-size:186px;line-height:206px;letter-spacing:-.02em;text-transform:uppercase;white-space:nowrap}
main{display:grid;grid-template-columns:640px minmax(0,1fr);gap:26px}
.photo{position:relative;height:400px;overflow:hidden;background:#1d6b33;color:#fff}
.photo svg{position:absolute;inset:0}
.score{position:absolute;inset:48px 0 auto;text-align:center;font-size:190px;line-height:210px;text-shadow:6px 6px 0 #0c3a1a}
.caption{position:absolute;inset:auto 0 0;max-height:108px;overflow:hidden;padding:12px 18px;background:#111;font-size:34px;line-height:1.235;font-weight:700;overflow-wrap:anywhere}
.side{height:400px;display:flex;flex-direction:column;gap:14px}
.star{padding:12px 16px 14px;background:#ffd400;border:4px solid #111}
.star small{display:block;font-size:28px;line-height:32px;text-transform:uppercase}
.star b{display:flex;justify-content:space-between;align-items:baseline;gap:14px;font-size:58px;line-height:66px;text-transform:uppercase;white-space:nowrap}
.star p{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;font-size:27px;line-height:31px;font-weight:600;overflow-wrap:anywhere}
.results{flex:1;min-height:0;container-type:size;display:grid;grid-template-columns:minmax(0,1fr) auto;column-gap:12px;align-content:start}
.results>span{--row:min(100cqh / var(--lines),44px);font-size:min(var(--row) * .87,31px);line-height:var(--row);font-weight:700;white-space:nowrap}
.results>.W,.results>.D,.results>.L{text-align:right}
.name{display:flex;gap:8px}
.name span,#star{overflow:hidden;text-overflow:ellipsis}
.name i{flex:none;font-size:.8em;font-weight:600;color:#555}
.W{color:#177a2c}.D{color:#555}.L{color:#c8161d}`;

/** A pitch from above, printed in dots. */
const PITCH = `<svg viewBox="0 0 640 400"><defs><pattern id="dots" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><circle cx="4" cy="4" r="1.7" fill="#0c3a1a" opacity=".55"/></pattern></defs><path fill="#2b8443" d="M0 0h80v400H0zM160 0h80v400h-80zM320 0h80v400h-80zM480 0h80v400h-80z"/><g fill="none" stroke="#fff" stroke-width="5" opacity=".45"><path d="M320 0v400M-5 37h110v230H-5M645 37H535v230h110"/><circle cx="320" cy="152" r="105"/></g><rect width="640" height="400" fill="url(#dots)"/></svg>`;

/**
 * Sizes the words to their boxes once the fonts are in: the splash stretches
 * to the full width (a very short one stops short of it, a very long one is
 * set smaller), and a long name or caption shrinks to fit.
 */
const FIT = `(async()=>{
await Promise.allSettled(['40px Anton','600 27px "Sofia Sans"','700 27px "Sofia Sans"'].map((f)=>document.fonts.load(f)));
await document.fonts.ready;
const id=(i)=>document.getElementById(i);
const splash=id("splash"),width=1040/splash.offsetWidth;
if(width<.8)splash.parentNode.style.fontSize=186*width/.8+"px";
splash.style.transform="scaleX("+Math.min(Math.max(width,.8),1.5)+")";
splash.style.display="inline-block";
const shrink=(el,min,over)=>{let size=parseFloat(getComputedStyle(el).fontSize);while(size>min&&over(el))el.style.fontSize=--size+"px"};
if(id("star"))shrink(id("star"),30,(el)=>el.scrollWidth>el.clientWidth);
shrink(id("caption"),24,(el)=>el.scrollHeight>el.clientHeight);
document.body.dataset.ready="";
})()`;
