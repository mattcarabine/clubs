/** Upper-cases the first letter: "goals per 90" becomes "Goals per 90". */
export function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Prose split into paragraphs at blank lines, with single line breaks folded
 * into spaces and empty paragraphs dropped.
 */
export function paragraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s*\n\s*/g, " ").trim())
    .filter(Boolean);
}

/**
 * The first sentence of some prose, e.g. a write-up's teaser or link
 * preview: up to and including the first ".", "!" or "?" that ends a word,
 * or the whole first paragraph if it never ends one.
 */
export function firstSentence(text: string): string {
  const [lead = ""] = paragraphs(text);
  return lead.match(/^.+?[.!?](?=\s|$)/)?.[0] ?? lead;
}

/**
 * What follows the first sentence, for a page that shows that sentence on its
 * own: the rest of the first paragraph, or the second when the first is only
 * that sentence. Empty when there is nothing more.
 */
export function afterFirstSentence(text: string): string {
  const [next = ""] = paragraphs(restOfText(text));
  return next;
}

/**
 * Everything after the first sentence, paragraphs and all, for a page that
 * opens on that sentence and gives the full piece lower down. Empty when
 * there is nothing more.
 */
export function restOfText(text: string): string {
  const [lead = "", ...others] = paragraphs(text);
  const rest = lead.slice(firstSentence(text).length).trim();
  return [rest, ...others].filter(Boolean).join("\n\n");
}

/** Prose cut into sentences, each ending with its ".", "!" or "?" where a word ends there. */
function sentences(text: string): string[] {
  return text.match(/.+?(?:[.!?](?=\s|$)|$)\s*/g) ?? [];
}

/**
 * The opening of some prose: as many whole sentences of the first paragraph
 * as fit in `max` characters, and always at least one.
 */
export function openingSentences(text: string, max = 240): string {
  const [lead = ""] = paragraphs(text);
  let opening = "";
  for (const sentence of sentences(lead)) {
    if (opening && (opening + sentence).trim().length > max) break;
    opening += sentence;
  }
  return opening.trim();
}

/**
 * From the sentence that `pattern` first matches to the end of its paragraph,
 * looking from the last paragraph back; the last paragraph when none does.
 */
export function fromSentence(text: string, pattern: RegExp): string {
  const blocks = paragraphs(text);
  for (const block of [...blocks].reverse()) {
    const all = sentences(block);
    const start = all.findIndex((sentence) => pattern.test(sentence));
    if (start >= 0) return all.slice(start).join("").trim();
  }
  return blocks.at(-1) ?? "";
}

/** Lower-cases the first letter, to run a label on in a sentence: "They rage quit" becomes "they rage quit". */
export function uncapitalise(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/**
 * At most `max` characters: a longer text is cut after the last whole word
 * that fits and ends with "…".
 */
export function clampText(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > 0 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

/** A thrown value's message, for logs and stored errors. */
export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
