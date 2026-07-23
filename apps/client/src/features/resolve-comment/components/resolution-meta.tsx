import { Group, Text } from "@mantine/core";
import { IconCircleCheckFilled } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { useAtomValue } from "jotai";
import { useTimeAgo } from "@/hooks/use-time-ago";
import { resolutionTagsAtom } from "@/features/resolve-comment/atoms/resolution-tags-atom";
import { ResolutionTagBadge } from "@/features/resolve-comment/components/resolution-tag-badge";
import { isThreadResolved } from "@/features/resolve-comment/utils/resolution";
import { ResolvableThread } from "@/features/resolve-comment/types";

interface ResolutionMetaProps {
  comment: ResolvableThread;
}

/**
 * A quiet, always-visible "Resolved by X · when · [tag]" line for a resolved
 * thread (synthesis §4: resolved threads stay quietly visible with traceability,
 * rather than being archived out of sight). Renders nothing for open threads.
 */
export function ResolutionMeta({ comment }: ResolutionMetaProps) {
  const { t } = useTranslation();
  const tag = useAtomValue(resolutionTagsAtom)[comment.id];
  const resolvedAgo = useTimeAgo(comment.resolvedAt ?? undefined);

  if (!isThreadResolved(comment)) return null;

  return (
    <Group gap={6} wrap="nowrap">
      <IconCircleCheckFilled
        size={14}
        color="var(--mantine-color-green-6)"
        style={{ flexShrink: 0 }}
      />
      <Text size="xs" c="dimmed" lineClamp={1}>
        {t("Resolved by {{name}}", {
          name: comment.resolvedBy?.name ?? t("someone"),
        })}{" "}
        · {resolvedAgo}
      </Text>
      {tag && <ResolutionTagBadge tag={tag} />}
    </Group>
  );
}

export default ResolutionMeta;
