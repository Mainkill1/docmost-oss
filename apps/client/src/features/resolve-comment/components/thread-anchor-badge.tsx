import { Badge, Tooltip } from "@mantine/core";
import { IconLinkOff } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import type { Editor } from "@tiptap/core";
import { useThreadAnchorState } from "@/features/resolve-comment/hooks/use-thread-anchor-state";
import { ResolvableThread } from "@/features/resolve-comment/types";

interface ThreadAnchorBadgeProps {
  comment: ResolvableThread;
  editor?: Editor | null;
}

/**
 * Surfaces an inline thread whose anchored text was edited/deleted as a visible
 * "Unanchored" state carrying the last-known quoted text (synthesis §4), instead
 * of silently dropping it. Renders nothing for anchored or page-level threads.
 */
export function ThreadAnchorBadge({ comment, editor }: ThreadAnchorBadgeProps) {
  const { t } = useTranslation();
  const state = useThreadAnchorState(comment, editor);

  if (state !== "unanchored") return null;

  return (
    <Tooltip
      label={comment.selection ?? t("Original text no longer exists")}
      withArrow
      multiline
      maw={280}
    >
      <Badge
        size="xs"
        variant="light"
        color="orange"
        leftSection={<IconLinkOff size={11} />}
      >
        {t("Unanchored")}
      </Badge>
    </Tooltip>
  );
}

export default ThreadAnchorBadge;
