/**
 * What we post to Discord. A Session (CLUBS-39, CLUBS-106) is its back page
 * as a picture, the write-up folded away under it and a button to its page,
 * or all of it as text when there is no picture; a Season Review (CLUBS-45)
 * is one embed. Pure, so they are unit tested.
 *
 * Club names, persona names and the model's text all reach Discord, so each
 * is escaped (`discordText`) and the webhook pings nobody
 * (`allowed_mentions`).
 */
import type { Outcome } from "~/lib/domain";
import { formatCalendarWeekday, londonDateKey } from "~/lib/london-time";
import { formatCount, formatDecimal } from "~/lib/number-format";
import { matchPath } from "~/lib/paths";
import { siteUrl } from "~/lib/site";
import { capitalise, clampText, paragraphs } from "~/lib/text";
import type { Award } from "~/stats/awards";
import { formatRecord, rageQuitAside } from "~/stats/link-preview";
import type { MatchSummary } from "~/stats/matches";
import { type PerformerTotals, sessionTopPerformer } from "~/stats/sessions";
import type { RecordSummary } from "~/stats/summaries";

import type { WebhookFile } from "./webhook";

/** The `sound-900` token in `app/app.css`, as Discord's integer colour. */
export const EMBED_COLOR = 0x0f3f7a;

/**
 * Third-party or model text made inert in Discord: on one line, with every
 * Markdown character escaped (so no formatting, masked link or `https://`
 * auto-link), and `@` broken by a zero-width space so nothing reads as a
 * mention, even where `allowed_mentions` would not apply.
 */
export function discordText(text: string): string {
  return text
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[\\*_~`|>#[\]()<:-]/g, "\\$&")
    .replace(/@/g, "@​");
}

/** Pings nobody, whatever the text says. */
const NO_MENTIONS = { parse: [] as [] };

/** The most text in one post: Discord refuses more than 4,000 characters over all its parts. */
export const MAX_POST_TEXT = 3_900;

/** Discord's numbers for the parts of a post (its "components"). */
export const COMPONENT = {
  row: 1,
  button: 2,
  text: 10,
  gallery: 12,
  container: 17,
  fold: 24,
} as const;

/** The message flag that says a post is made of components. */
const COMPONENTS_FLAG = 1 << 15;
/** A button that opens a link. */
const LINK_BUTTON = 5;

interface TextDisplay {
  type: typeof COMPONENT.text;
  content: string;
}

interface Fold {
  label: string;
  description: string;
  expanded?: boolean;
  components: TextDisplay[];
}

type Part =
  | TextDisplay
  | {
      type: typeof COMPONENT.gallery;
      items: { media: { url: string }; description: string }[];
    }
  | { type: typeof COMPONENT.fold; items: Fold[] }
  | {
      type: typeof COMPONENT.row;
      components: {
        type: typeof COMPONENT.button;
        style: typeof LINK_BUTTON;
        label: string;
        url: string;
      }[];
    };

type Container = {
  type: typeof COMPONENT.container;
  accent_color: number;
  components: Part[];
};

export interface SessionPostBody {
  flags: number;
  allowed_mentions: { parse: [] };
  components: (Part | Container)[];
}

/** One way to post a Session. */
export interface SessionLayout {
  body: SessionPostBody;
  file?: WebhookFile;
}

export interface SessionPostInput {
  /** The Session page, absolute. */
  url: string;
  start: Date;
  record: RecordSummary;
  /** Oldest first. */
  matches: readonly MatchSummary[];
  players: readonly PerformerTotals[];
  /** Each Match's headline (CLUBS-43), by Match ID. */
  headlines: ReadonlyMap<string, string>;
  /** The Session recap, if written. */
  recap: string | null;
  /** The Session's Milestone headlines, oldest first: "Loltown95 — 50th goal". */
  milestones: readonly string[];
}

/** The back page as drawn, with what it says in words. */
export interface PostPicture {
  png: Blob;
  alt: string;
}

/** Discord cuts a picture's description off here. */
const MAX_ALT_LENGTH = 1_024;

const PICTURE_NAME = "back-page.png";

/**
 * The ways to post a Session, best first. Discord's folding sections are new
 * and it does not say whether a webhook may post them, nor a picture among
 * components, so each post has plainer ones behind it for when Discord
 * refuses it outright (`run.ts`): the picture with the write-up folded away,
 * the picture with the recap's opening instead, then text alone.
 */
export function sessionLayouts(
  input: SessionPostInput,
  picture: PostPicture | null,
): SessionLayout[] {
  if (!picture) return [textPost(input, true), textPost(input, false)];
  return [
    picturePost(input, picture, true),
    picturePost(input, picture, false),
    textPost(input, false),
  ];
}

function picturePost(
  input: SessionPostInput,
  { png, alt }: PostPicture,
  folds: boolean,
): SessionLayout {
  const writeUp = folds
    ? writeUpFold(input, MAX_POST_TEXT)
    : opening(input, MAX_POST_TEXT);
  return {
    body: post([
      {
        type: COMPONENT.gallery,
        items: [
          {
            media: { url: `attachment://${PICTURE_NAME}` },
            description: clampText(alt, MAX_ALT_LENGTH),
          },
        ],
      },
      ...writeUp,
      sessionButton(input.url),
    ]),
    file: { name: PICTURE_NAME, content: png },
  };
}

/** The accent down the side of the text post: how the night went overall. */
const ACCENT: Record<Outcome, number> = {
  W: 0x7ac943,
  D: 0x8fa1b0,
  L: 0xef5b5b,
};

/** The Session with no picture: the record, the star, then its results, ratings and write-up. */
function textPost(input: SessionPostInput, folds: boolean): SessionLayout {
  const { wins, losses } = input.record;
  const top = sessionTopPerformer(input.players);
  const lead = [
    text(heading(input)),
    ...(top ? [text(starSentence(top))] : []),
  ];
  const results = fitLines(input.matches.map(resultLine(input)), 1_800);
  const ratings = fitLines(playerRatings(input.players), 600);
  const details: Part[] = folds
    ? [
        {
          type: COMPONENT.fold,
          items: [
            {
              label: "Results",
              description: formatCount(
                input.matches.length,
                "match",
                "matches",
              ),
              expanded: true,
              components: [text(results)],
            },
            ...(ratings
              ? [
                  {
                    label: "Player ratings",
                    description: "Average over the night",
                    components: [text(ratings)],
                  },
                ]
              : []),
          ],
        },
      ]
    : [text(results)];
  const room = MAX_POST_TEXT - textLength([...lead, ...details]);
  return {
    body: post([
      {
        type: COMPONENT.container,
        accent_color: ACCENT[wins > losses ? "W" : losses > wins ? "L" : "D"],
        components: [
          ...lead,
          ...details,
          ...(folds ? writeUpFold(input, room) : opening(input, room)),
          sessionButton(input.url),
        ],
      },
    ]),
  };
}

function post(components: SessionPostBody["components"]): SessionPostBody {
  return { flags: COMPONENTS_FLAG, allowed_mentions: NO_MENTIONS, components };
}

function text(content: string): TextDisplay {
  return { type: COMPONENT.text, content };
}

function sessionButton(url: string): Part {
  return {
    type: COMPONENT.row,
    components: [
      {
        type: COMPONENT.button,
        style: LINK_BUTTON,
        label: "Full session",
        url,
      },
    ],
  };
}

const WRITE_UP = {
  label: "The write-up",
  description: "How the night went, in full",
};

/** The whole recap and the Milestones, folded away; nothing without either. */
function writeUpFold(input: SessionPostInput, room: number): Part[] {
  const milestones = milestoneText(input);
  const left =
    room -
    WRITE_UP.label.length -
    WRITE_UP.description.length -
    milestones.length;
  const recap = fitParagraphs(paragraphs(input.recap ?? ""), left);
  const components = [recap, milestones].filter(Boolean).map(text);
  if (components.length === 0) return [];
  return [
    {
      type: COMPONENT.fold,
      items: [
        // Without a recap it holds only the Milestones, so it says so.
        {
          ...(recap
            ? WRITE_UP
            : { label: "Milestones", description: "What was reached tonight" }),
          components,
        },
      ],
    },
  ];
}

/** The recap's first paragraph and the Milestones, in the open. */
function opening(input: SessionPostInput, room: number): Part[] {
  const milestones = milestoneText(input);
  const lede = fitParagraphs(
    paragraphs(input.recap ?? "").slice(0, 1),
    room - milestones.length - 100,
  );
  return [lede, milestones].filter(Boolean).map(text);
}

function milestoneText({ milestones }: SessionPostInput): string {
  if (milestones.length === 0) return "";
  return `**Milestones**\n${fitLines(milestones.map(discordText), 800)}`;
}

/** "Won 2, drew 1, lost 3", then the day and the goals. */
function heading({ record, start }: SessionPostInput): string {
  const { wins, draws, losses, goalsFor, goalsAgainst } = record;
  const results = [
    wins > 0 && `won ${wins}`,
    draws > 0 && `drew ${draws}`,
    losses > 0 && `lost ${losses}`,
  ].filter(Boolean);
  return [
    `## ${capitalise(results.join(", "))}`,
    `-# ${formatCalendarWeekday(londonDateKey(start))} · ${goalsFor} scored, ${goalsAgainst} conceded`,
  ].join("\n");
}

/** "**Kabeeble** was star of the night: 5 goals, 4 assists, rated 8.3." */
function starSentence(top: PerformerTotals): string {
  const did = [
    top.goals > 0 && formatCount(top.goals, "goal", "goals"),
    top.assists > 0 && formatCount(top.assists, "assist", "assists"),
    top.averageRating !== null && `rated ${formatDecimal(top.averageRating)}`,
  ].filter(Boolean);
  return `**${discordText(top.name)}** was star of the night${did.length > 0 ? `: ${did.join(", ")}` : ""}.`;
}

/** Beside the letter, so a result never rests on its colour. */
const OUTCOME_SQUARE: Record<Outcome, string> = {
  W: "🟩",
  D: "⬜",
  L: "🟥",
};

/** "🟥 **L 2–5** [BurgerFizzpopFC](…)", the name linking to the Match, over its headline in small print. */
function resultLine({ headlines }: SessionPostInput) {
  return (match: MatchSummary): string => {
    const { matchId, outcome, goalsFor, goalsAgainst, opponent } = match;
    const headline = headlines.get(matchId);
    const result = [
      `${OUTCOME_SQUARE[outcome]} **${outcome} ${goalsFor}–${goalsAgainst}**`,
      `[${discordText(opponent.name)}](${siteUrl(matchPath(matchId))})`,
      rageQuitAside(match),
    ].filter(Boolean);
    return result.join(" ") + (headline ? `\n-# ${discordText(headline)}` : "");
  };
}

/** "**Kabeeble** 8.3", the best first. */
function playerRatings(players: readonly PerformerTotals[]): string[] {
  return players
    .filter((p) => p.averageRating !== null)
    .sort((a, b) => (b.averageRating ?? 0) - (a.averageRating ?? 0))
    .map((p) => `**${discordText(p.name)}** ${formatDecimal(p.averageRating)}`);
}

/** Every character of text in some parts, as Discord counts it. */
function textLength(parts: readonly Part[]): number {
  let length = 0;
  for (const part of parts) {
    if (part.type === COMPONENT.text) length += part.content.length;
    if (part.type === COMPONENT.fold) {
      for (const { label, description, components } of part.items) {
        length += label.length + description.length + textLength(components);
      }
    }
  }
  return length;
}

/** Paragraphs made inert and joined, within `room` characters: the last that fits is cut short. */
function fitParagraphs(texts: readonly string[], room: number): string {
  const kept: string[] = [];
  let left = room;
  for (const paragraph of texts.map(discordText)) {
    if (left < paragraph.length + 2) {
      // Cut between words, so never inside an escape.
      if (left > 100) kept.push(clampText(paragraph, left - 2));
      break;
    }
    kept.push(paragraph);
    left -= paragraph.length + 2;
  }
  return kept.join("\n\n");
}

/**
 * The lines joined, within `room` characters: lines that would pass it are
 * left out and counted instead ("…and 3 more").
 */
function fitLines(lines: readonly string[], room: number): string {
  const kept: string[] = [];
  let length = 0;
  for (const [i, line] of lines.entries()) {
    const more = `…and ${lines.length - i} more`;
    const isLast = i === lines.length - 1;
    // Always leave room for the "…and N more" line unless this is the last.
    if (length + line.length + 1 + (isLast ? 0 : more.length + 1) > room) {
      kept.push(more);
      break;
    }
    kept.push(line);
    length += line.length + 1;
  }
  return kept.join("\n");
}

/** The Season Review's post. */
export interface WebhookBody {
  allowed_mentions: { parse: [] };
  embeds: [Embed];
}

interface Embed {
  title: string;
  url: string;
  color: number;
  description: string;
  fields: { name: string; value: string }[];
}

/** How many Award winners a Season Review post names. */
export const POSTED_AWARDS = 3;

export interface SeasonReviewPostInput {
  /** The review page, absolute. */
  url: string;
  number: number;
  record: Pick<RecordSummary, "wins" | "draws" | "losses">;
  /** In the review's order; the first `POSTED_AWARDS` are named. */
  awards: readonly Pick<Award, "title" | "name" | "value" | "unit">[];
}

/**
 * The Discord post announcing a Season Review (CLUBS-45): "Season 3 Review
 * is in", the link, the recorded W-D-L and the first `POSTED_AWARDS`
 * Awards' winners. The page itself tells the story.
 */
export function seasonReviewPostBody(
  input: SeasonReviewPostInput,
): WebhookBody {
  return {
    allowed_mentions: NO_MENTIONS,
    embeds: [
      {
        title: `Season ${input.number} Review is in`,
        url: input.url,
        color: EMBED_COLOR,
        description: `${formatRecord(input.record)}. The Awards, the best and worst of it, and a look at next Season.`,
        fields: input.awards.slice(0, POSTED_AWARDS).map((award) => ({
          name: award.title,
          value: `${discordText(award.name)} · ${award.value} ${award.unit}`,
        })),
      },
    ],
  };
}
