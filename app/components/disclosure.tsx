import type { ReactNode } from "react";

/** More of the same, folded away until it is asked for. `label` says what: "More of what they add". */
export function Disclosure({
  label,
  className = "",
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <details className={className}>
      <summary className="w-fit cursor-pointer font-semibold text-sound-300 marker:text-ink-muted hover:text-ink">
        {label}
      </summary>
      <div className="mt-3">{children}</div>
    </details>
  );
}
