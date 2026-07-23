import { Alert } from "@mantine/core";
import { IconHistory } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { PageVerificationInfo } from "@/features/page-verification/types";
import { isTrustedStatus } from "@/features/page-verification/utils/status-meta";
import { isEditedSinceVerified } from "@/features/page-verification/utils/freshness";
import { timeAgo } from "@/lib/time.ts";

interface DriftBannerProps {
  info: PageVerificationInfo;
  /** The page's own last-modified time (from the page query). */
  pageUpdatedAt?: string | Date | null;
}

/**
 * Our differentiation: a revision-drift signal. When a trusted page is edited
 * after it was verified, we surface a "verified, then edited" banner instead
 * of silently keeping a stale check — an approximate, client-only take on
 * MediaWiki FlaggedRevs' stable-vs-pending awareness.
 *
 * TODO(cleanroom): showing the exact "N changes since verification" count
 * requires the server to bind a verification to a specific page revision and
 * expose an edits-since counter on the info object; the current contract only
 * carries `verifiedAt`, so we compare it against the page's `updatedAt`.
 */
export function DriftBanner({ info, pageUpdatedAt }: DriftBannerProps) {
  const { t } = useTranslation();

  if (!isTrustedStatus(info.status)) return null;
  if (!isEditedSinceVerified(info.verifiedAt, pageUpdatedAt)) return null;

  return (
    <Alert
      color="yellow"
      variant="light"
      icon={<IconHistory size={18} />}
      title={t("Changed after verification")}
    >
      {t(
        "Someone edited this page {{when}}, later than its most recent verification. Verify it again to mark it trusted.",
        { when: pageUpdatedAt ? timeAgo(new Date(pageUpdatedAt)) : "" },
      )}
    </Alert>
  );
}
