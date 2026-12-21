/**
 * A Match's tabloid headline (at most 80 characters, CLUBS-43) under its hero
 * ScoreBar. Ordinary site copy: no label says who wrote it. Without one,
 * render nothing and the score stands alone.
 */
export function MatchHeadline({ text }: { text: string }) {
  return (
    <p className="mt-4 font-bold text-2xl text-ink leading-tight">{text}</p>
  );
}
