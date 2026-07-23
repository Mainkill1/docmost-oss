import { Menu, Tooltip } from "@mantine/core";
import { IconCircleCheck, IconCircleCheckFilled } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import type { Editor } from "@tiptap/core";
import { useThreadResolution } from "@/features/resolve-comment/hooks/use-thread-resolution";
import { useResolutionEntitlement } from "@/features/resolve-comment/hooks/use-resolution-entitlement";
import { isParentThread } from "@/features/resolve-comment/utils/resolution";
import { ResolvableThread } from "@/features/resolve-comment/types";

interface ResolveMenuItemProps {
  comment: ResolvableThread;
  editor?: Editor | null;
  /** Overrides the entitlement hook (e.g. cloud license gating from integration). */
  entitled?: boolean;
  /** Optional upgrade-prompt text for the disabled/unentitled variant. */
  upgradeLabel?: string;
}

/**
 * Overflow-menu entry for a per-comment action menu (spec §2). Drop this inside an
 * existing `<Menu.Dropdown>`. It renders only on parent comments; label and icon
 * mirror the current state. When unentitled it renders disabled with an upgrade
 * tooltip instead of disappearing (spec §2, §7).
 */
export function ResolveMenuItem({
  comment,
  editor,
  entitled,
  upgradeLabel,
}: ResolveMenuItemProps) {
  const { t } = useTranslation();
  const defaultEntitled = useResolutionEntitlement();
  const isEntitled = entitled ?? defaultEntitled;
  const { resolved, isPending, toggle } = useThreadResolution(comment, {
    editor,
  });

  if (!isParentThread(comment)) return null;

  if (!isEntitled) {
    return (
      <Tooltip
        label={upgradeLabel ?? t("Upgrade to resolve comments")}
        position="left"
        withinPortal={false}
      >
        <Menu.Item disabled leftSection={<IconCircleCheck size={14} />}>
          {t("Resolve comment")}
        </Menu.Item>
      </Tooltip>
    );
  }

  return (
    <Menu.Item
      onClick={() => void toggle()}
      disabled={isPending}
      leftSection={
        resolved ? (
          <IconCircleCheckFilled size={14} />
        ) : (
          <IconCircleCheck size={14} />
        )
      }
    >
      {resolved ? t("Re-open comment") : t("Resolve comment")}
    </Menu.Item>
  );
}

export default ResolveMenuItem;
