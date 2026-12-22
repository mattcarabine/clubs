import type { JobWriteup } from "~/ai/writeups";
import {
  AiWriteup,
  Disclosure,
  EmptyState,
  SectionHeading,
} from "~/components";
import { coachingWeek } from "~/lib/coaching-week";
import { formatLondonDate } from "~/lib/london-time";
import { fromSentence } from "~/lib/text";

/** Who the notes are signed by: the squad's in-joke (owner, 2026-10-18). */
export const COACHING_SIGN_OFF = "The Gaff";

/** How many weeks of notes the profile shows, the latest included. */
export const COACHING_WEEKS_SHOWN = 9;

/**
 * What to work on, from a week's notes: "Next week: press to block the pass."
 * The writer ends the last point with it, so without one it is that point.
 */
export function coachingFocus(text: string): string {
  return fromSentence(text, /\bnext week\b/i);
}

/**
 * "Coaching notes" (CLUBS-44): the latest week's notes, signed off by The
 * Gaff, then earlier weeks behind a disclosure. `notes` is newest first, one
 * per week (the job's subject). Neither the job nor the filters change them.
 */
export function CoachingNotes({ notes }: { notes: readonly JobWriteup[] }) {
  const [latest, ...earlier] = notes;
  if (!latest) {
    return (
      <EmptyState
        title="No coaching notes yet"
        description="They are written each Monday for everyone who played the week before."
      />
    );
  }
  return (
    <section aria-label="Coaching notes">
      <SectionHeading
        title="Coaching notes"
        subtitle={`${weekLabel(latest.jobSubjectKey)}, every job together. The job and filters above don't change this.`}
      />
      <WeekNotes note={latest} />
      {earlier.length > 0 && (
        <Disclosure
          label={`Earlier weeks (${earlier.length})`}
          className="mt-6"
        >
          <ol className="space-y-8">
            {earlier.map((note) => (
              <li key={note.jobSubjectKey}>
                <h3 className="mb-2 font-semibold text-ink-soft">
                  {weekLabel(note.jobSubjectKey)}
                </h3>
                <WeekNotes note={note} />
              </li>
            ))}
          </ol>
        </Disclosure>
      )}
    </section>
  );
}

function WeekNotes({ note }: { note: JobWriteup }) {
  return (
    <AiWriteup
      label={`Coaching notes, ${weekLabel(note.jobSubjectKey)}`}
      text={note.text}
      writtenAt={note.writtenAt}
      signOff={COACHING_SIGN_OFF}
      points
    />
  );
}

/** "Week of Mon 12 Oct". */
export function weekLabel(start: string): string {
  return `Week of ${formatLondonDate(coachingWeek(start).from)}`;
}
