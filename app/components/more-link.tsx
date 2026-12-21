import type { ReactNode } from "react";
import { Link, type To } from "react-router";

/** A link on from a section to the page or tab with the rest of it. */
export function MoreLink({
  to,
  className = "",
  children,
}: {
  to: To;
  /** The space above it. */
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link
      to={to}
      className={`inline-block font-semibold text-sound-300 hover:text-ink hover:underline ${className}`}
    >
      {children}
    </Link>
  );
}
