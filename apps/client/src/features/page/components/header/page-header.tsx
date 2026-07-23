import classes from "./page-header.module.css";
import PageHeaderMenu from "@/features/page/components/header/page-header-menu.tsx";
import { Badge, Group, Text } from "@mantine/core";
import Breadcrumb from "@/features/page/components/breadcrumbs/breadcrumb.tsx";
import { useParams } from "react-router-dom";
import { extractPageSlugId } from "@/lib";
import { usePageQuery } from "@/features/page/queries/page-query";
import { usePageVerificationInfoQuery } from "@/ee/page-verification/queries/page-verification-query";
import { getStatusColor, getStatusLabel } from "@/ee/page-verification/components/verification-status";
import { useTranslation } from "react-i18next";
import { useTimeAgo } from "@/hooks/use-time-ago";
import { useEmbedMode } from "@/features/embed/hooks/use-embed-mode";

interface Props {
  readOnly?: boolean;
}
export default function PageHeader({ readOnly }: Props) {
  const { t } = useTranslation();
  const { isEmbedded } = useEmbedMode();
  const { pageSlug } = useParams();
  const pageId = extractPageSlugId(pageSlug);
  const { data: page } = usePageQuery({ pageId });
  const { data: verificationInfo } = usePageVerificationInfoQuery(page?.id);
  const updatedAgo = useTimeAgo(page?.updatedAt);
  const reviewedAgo = useTimeAgo(verificationInfo?.verifiedAt ?? undefined);
  const verificationStatus = verificationInfo?.status ?? "none";
  const verificationColor = getStatusColor(verificationStatus).split(".")[0];
  const verificationLabel = getStatusLabel(verificationStatus, t);

  return (
    <div className={classes.header} data-page-header="true">
      <Group justify="space-between" h="100%" px="md" wrap="nowrap" className={classes.group}>
        {isEmbedded ? (
          <Group wrap="nowrap" gap="sm" className={classes.metaGroup}>
            {verificationStatus !== "none" && verificationLabel && (
              <Badge
                variant="light"
                color={verificationColor}
                radius="sm"
                size="sm"
                className={classes.statusBadge}
              >
                {verificationLabel}
              </Badge>
            )}

            {updatedAgo && (
              <Text size="sm" c="dimmed" lineClamp={1} className={classes.metaText}>
                {t("Updated {{time}}", { time: updatedAgo })}
              </Text>
            )}

            {reviewedAgo && (
              <Text size="sm" c="dimmed" lineClamp={1} className={classes.metaText}>
                {t("Last reviewed {{time}}", { time: reviewedAgo })}
              </Text>
            )}
          </Group>
        ) : (
          <Breadcrumb />
        )}

        <Group justify="flex-end" h="100%" px="md" wrap="nowrap" gap="var(--mantine-spacing-xs)">
          <PageHeaderMenu readOnly={readOnly} />
        </Group>
      </Group>
    </div>
  );
}
