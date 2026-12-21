import { paragraphs } from "~/lib/text";

import { LondonTime } from "./london-time";

type AiWriteupProps = {
  /** Plain prose; blank lines separate paragraphs. Never rendered as HTML. */
  text: string;
  /** When it was written, shown as "Filed …". */
  writtenAt: Date;
  /** Closes advice aimed at one Squad Member, e.g. "The Gaff". */
  signOff?: string;
  /** Names the piece for screen readers, e.g. "Session recap". */
  label: string;
  /**
   * Shows each paragraph as a point in a list, with no lede: short notes
   * such as a Squad Member's coaching notes.
   */
  points?: boolean;
};

/**
 * A written piece (a Session recap, a Match report, the State of the club,
 * coaching notes) as ordinary site copy: a lede, then paragraphs (or a list
 * of points), then when it was filed. It carries no label saying who or
 * what wrote it (docs/adr/0006).
 */
export function AiWriteup({
  text,
  writtenAt,
  signOff,
  label,
  points = false,
}: AiWriteupProps) {
  const pieces = paragraphs(text);
  const [lede, ...rest] = pieces;
  return (
    <article aria-label={label} className="min-w-0 bg-shale-900 p-5 sm:p-8">
      <div className="max-w-prose space-y-3 text-ink-soft leading-relaxed">
        {points ? (
          <ul className="list-disc space-y-3 pl-5 marker:text-ink-muted">
            {pieces.map((point, i) => (
              // Points never reorder, so their position is a stable key.
              // biome-ignore lint/suspicious/noArrayIndexKey: see above.
              <li key={i} className="wrap-anywhere">
                {point}
              </li>
            ))}
          </ul>
        ) : (
          <>
            {lede && <p className="text-ink text-lg leading-snug">{lede}</p>}
            {rest.map((paragraph, i) => (
              // Paragraphs never reorder, so their position is a stable key.
              // biome-ignore lint/suspicious/noArrayIndexKey: see above.
              <p key={i}>{paragraph}</p>
            ))}
          </>
        )}
        {signOff && <p className="font-bold text-ink">— {signOff}</p>}
      </div>
      <p className="mt-4 text-ink-muted text-sm">
        Filed <LondonTime date={writtenAt} format="moment" />
      </p>
    </article>
  );
}
