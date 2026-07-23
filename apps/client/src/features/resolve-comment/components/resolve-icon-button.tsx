import { useState } from "react";
import { ActionIcon, Tooltip } from "@mantine/core";
import { IconCircleCheck, IconCircleCheckFilled } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import type { Editor } from "@tiptap/core";
import { useThreadResolution } from "@/features/resolve-comment/hooks/use-thread-resolution";
import { useResolutionEntitlement } from "@/features/resolve-comment/hooks/use-resolution-entitlement";
import { ResolutionTagPicker } from "@/features/resolve-comment/components/resolution-tag-picker";
import { ResolvableThread } from "@/features/resolve-comment/types";

interface ResolveIconButtonProps {
  comment: ResolvableThread;
  editor?: Editor | null;
  /** Overrides the entitlement hook (e.g. cloud license gating from integration). */
  entitled?: boolean;
  /** Prompt for a decision tag when resolving (default true). */
  captureTag?: boolean;
}

/**
 * Inline hover icon-button on a parent comment (spec §2). Outline/neutral check
 * when open, filled/positive check when resolved; tooltip mirrors the action;
 * shows a loading state in flight. Hidden entirely when not entitled (spec §7).
 *
 * On resolve (not re-open) it nudges a decision tag via a popover; re-open is
 * always a single click.
 */
export function ResolveIconButton({
  comment,
  editor,
  entitled,
  captureTag = true,
}: ResolveIconButtonProps) {
  const { t } = useTranslation();
  const defaultEntitled = useResolutionEntitlement();
  const isEntitled = entitled ?? defaultEntitled;
  const { resolved, isPending, toggle } = useThreadResolution(comment, {
    editor,
  });
  const [pickerOpen, setPickerOpen] = useState(false);

  if (!isEntitled) return null;

  const label = resolved ? t("Re-open comment") : t("Resolve comment");
  const shouldPromptTag = captureTag && !resolved;

  const handleClick = () => {
    if (shouldPromptTag) {
      setPickerOpen((o) => !o);
      return;
    }
    void toggle();
  };

  const iconButton = (
    <ActionIcon
      variant="subtle"
      color={resolved ? "green" : "gray"}
      loading={isPending}
      aria-label={label}
      onClick={handleClick}
    >
      {resolved ? (
        <IconCircleCheckFilled size={18} />
      ) : (
        <IconCircleCheck size={18} />
      )}
    </ActionIcon>
  );

  // Re-open (or tag capture disabled): plain button with a tooltip.
  if (!shouldPromptTag) {
    return (
      <Tooltip label={label} withArrow position="top">
        {iconButton}
      </Tooltip>
    );
  }

  // Resolve: the icon is the popover target so a decision tag can be chosen first.
  return (
    <ResolutionTagPicker
      opened={pickerOpen}
      onClose={() => setPickerOpen(false)}
      onSelect={(tag) => {
        setPickerOpen(false);
        void toggle(tag);
      }}
      onSkip={() => {
        setPickerOpen(false);
        void toggle();
      }}
    >
      {iconButton}
    </ResolutionTagPicker>
  );
}

export default ResolveIconButton;
