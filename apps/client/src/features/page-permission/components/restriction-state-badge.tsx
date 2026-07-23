import { ReactNode } from "react";
import { Indicator } from "@mantine/core";

interface RestrictionStateBadgeProps {
  /** The page carries a restriction (lock badge). */
  restricted?: boolean;
  /** The page is publicly shared (globe badge). Restriction takes precedence. */
  shared?: boolean;
  children: ReactNode;
}

/**
 * Presentational badge overlay for the Share button: a lock dot when the page
 * is restricted, a globe-green dot when publicly shared, nothing otherwise.
 * Pure presentation — integration code wraps the real Share button with it and
 * feeds the booleans (e.g. from `usePageRestrictionState`).
 *
 * A restricted page cannot also be publicly shared, so restriction wins when
 * both flags are somehow set.
 */
export function RestrictionStateBadge({
  restricted,
  shared,
  children,
}: RestrictionStateBadgeProps) {
  if (restricted) {
    return (
      <Indicator color="red" size={8} offset={2} withBorder>
        {children}
      </Indicator>
    );
  }
  if (shared) {
    return (
      <Indicator color="green" size={8} offset={2} withBorder>
        {children}
      </Indicator>
    );
  }
  return <>{children}</>;
}
