import type { Standing } from "~/stats/event-stats";

const STANDING = {
  muchBetter: { word: "Much better", className: "font-bold text-win" },
  better: { word: "Better", className: "text-win" },
  level: { word: "Level", className: "text-ink-muted" },
  worse: { word: "Worse", className: "text-loss" },
  muchWorse: { word: "Much worse", className: "font-bold text-loss" },
} as const satisfies Record<Standing, { word: string; className: string }>;

/**
 * Where a figure stands against its yardstick, "Much better" to "Much worse"
 * (CLUBS-97), in the colour that is good for us. Place it on `shale-900` or
 * darker, which the `loss` text needs.
 */
export function StandingWord({ standing }: { standing: Standing }) {
  const { word, className } = STANDING[standing];
  return <span className={`text-sm ${className}`}>{word}</span>;
}
