import { ReactNode } from "react";
import { Popover, Stack, Button, Text, Divider } from "@mantine/core";
import { useTranslation } from "react-i18next";
import {
  RESOLUTION_TAGS,
  ResolutionTag,
} from "@/features/resolve-comment/types";

interface ResolutionTagPickerProps {
  opened: boolean;
  onClose: () => void;
  /** Resolve with a decision tag. */
  onSelect: (tag: ResolutionTag) => void;
  /** Resolve without picking a tag. */
  onSkip: () => void;
  /** Trigger element (typically the resolve icon button). */
  children: ReactNode;
}

/**
 * Optional-but-nudged decision-outcome capture on resolve (synthesis §4). Turns a
 * binary resolve into lightweight decision-logging so the "why" is recorded. Users
 * can always skip it, keeping the flow one click when they don't care.
 */
export function ResolutionTagPicker({
  opened,
  onClose,
  onSelect,
  onSkip,
  children,
}: ResolutionTagPickerProps) {
  const { t } = useTranslation();

  return (
    <Popover
      opened={opened}
      onChange={(o) => !o && onClose()}
      position="bottom-end"
      withArrow
      shadow="md"
      width={200}
      trapFocus
    >
      <Popover.Target>{children}</Popover.Target>
      <Popover.Dropdown>
        <Text size="xs" c="dimmed" mb="xs">
          {t("Why are you resolving this?")}
        </Text>
        <Stack gap={4}>
          {RESOLUTION_TAGS.map((meta) => (
            <Button
              key={meta.value}
              size="compact-sm"
              variant="light"
              color={meta.color}
              justify="flex-start"
              onClick={() => onSelect(meta.value)}
            >
              {t(meta.labelKey)}
            </Button>
          ))}
        </Stack>
        <Divider my="xs" />
        <Button
          size="compact-sm"
          variant="subtle"
          color="gray"
          fullWidth
          onClick={onSkip}
        >
          {t("Resolve without a tag")}
        </Button>
      </Popover.Dropdown>
    </Popover>
  );
}

export default ResolutionTagPicker;
