/**
 * Colored choice chip + color-swatch picker (Unit F2).
 *
 * Shared by select/status/multiSelect renderers and the choice editor. A chip is
 * a light Mantine Badge tinted by the choice's `color` (a theme color name), or
 * neutral gray when colors are disabled / no color set.
 */

import React from "react";
import { Badge, ColorSwatch, Group, useMantineTheme } from "@mantine/core";
import type { IBaseChoice } from "@/features/base/types/base.types";
import { CHOICE_COLORS } from "./util";

interface ChoiceChipProps {
  choice: IBaseChoice;
  disableColors?: boolean;
  dense?: boolean;
  /** optional remove affordance (multiSelect editors). */
  onRemove?: () => void;
  maxWidth?: number | string;
}

/** A single colored choice chip. */
export function ChoiceChip({
  choice,
  disableColors,
  dense,
  onRemove,
  maxWidth,
}: ChoiceChipProps) {
  const color = disableColors ? "gray" : choice.color || "gray";
  return (
    <Badge
      color={color}
      variant="light"
      radius="sm"
      size={dense ? "sm" : "md"}
      style={{
        maxWidth,
        textTransform: "none",
        cursor: "inherit",
      }}
      rightSection={
        onRemove ? (
          <span
            role="button"
            aria-label="remove"
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onRemove();
            }}
            style={{ cursor: "pointer", lineHeight: 1, paddingLeft: 2 }}
          >
            ×
          </span>
        ) : undefined
      }
    >
      {choice.name || " "}
    </Badge>
  );
}

interface ColorPickerProps {
  value?: string;
  onChange: (color: string) => void;
}

/** A compact grid of choice-color swatches. */
export function ChoiceColorPicker({ value, onChange }: ColorPickerProps) {
  const theme = useMantineTheme();
  return (
    <Group gap={6} wrap="wrap" p={4}>
      {CHOICE_COLORS.map((name) => {
        const shade = theme.colors[name]?.[6] ?? name;
        const selected = value === name;
        return (
          <ColorSwatch
            key={name}
            component="button"
            type="button"
            color={shade}
            size={20}
            onClick={() => onChange(name)}
            aria-label={name}
            style={{
              cursor: "pointer",
              outline: selected
                ? `2px solid var(--mantine-color-blue-filled)`
                : "none",
              outlineOffset: 2,
            }}
          />
        );
      })}
    </Group>
  );
}
