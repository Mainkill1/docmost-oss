import React from "react";
import { useTranslation } from "react-i18next";
import {
  ActionIcon,
  Box,
  Button,
  Group,
  SegmentedControl,
  Select,
  Stack,
  Text,
} from "@mantine/core";
import {
  IconChevronDown,
  IconChevronUp,
  IconPlus,
  IconTrash,
} from "@tabler/icons-react";
import type {
  IBase,
  IBaseSort,
  SortDirection,
} from "@/features/base/types/base.types";

/**
 * Bases — ordered multi-sort editor (Work Unit G).
 *
 * Edits an ordered `IBaseSort[]` (add / remove / reorder / flip direction). The
 * order of the list *is* the sort precedence. Reordering uses up/down moves
 * (deterministic, keyboard-reachable) rather than pointer DnD.
 */

interface SortConfigProps {
  base: IBase;
  value: IBaseSort[] | undefined;
  onChange: (sorts: IBaseSort[]) => void;
}

export function SortConfig({ base, value, onChange }: SortConfigProps) {
  const { t } = useTranslation();
  const sorts = value ?? [];
  const properties = base.properties;

  const used = new Set(sorts.map((s) => s.propertyId));
  const firstUnused = properties.find((p) => !used.has(p.id)) ?? properties[0];

  const setAt = (index: number, sort: IBaseSort) =>
    onChange(sorts.map((s, i) => (i === index ? sort : s)));

  const removeAt = (index: number) =>
    onChange(sorts.filter((_, i) => i !== index));

  const move = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= sorts.length) return;
    const next = [...sorts];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    onChange(next);
  };

  const add = () => {
    if (!firstUnused) return;
    onChange([...sorts, { propertyId: firstUnused.id, direction: "asc" }]);
  };

  if (properties.length === 0) {
    return (
      <Text size="sm" c="dimmed">
        {t("This base has no fields to sort by.")}
      </Text>
    );
  }

  return (
    <Box miw={320} maw={480}>
      <Stack gap="xs">
        {sorts.length === 0 && (
          <Text size="xs" c="dimmed">
            {t("No sorts applied.")}
          </Text>
        )}
        {sorts.map((sort, i) => (
          <Group key={i} gap="xs" wrap="nowrap" align="center">
            <Stack gap={0}>
              <ActionIcon
                size="xs"
                variant="subtle"
                disabled={i === 0}
                aria-label={t("Move up")}
                onClick={() => move(i, -1)}
              >
                <IconChevronUp size={12} />
              </ActionIcon>
              <ActionIcon
                size="xs"
                variant="subtle"
                disabled={i === sorts.length - 1}
                aria-label={t("Move down")}
                onClick={() => move(i, 1)}
              >
                <IconChevronDown size={12} />
              </ActionIcon>
            </Stack>
            <Select
              size="xs"
              searchable
              value={sort.propertyId}
              onChange={(propertyId) =>
                propertyId && setAt(i, { ...sort, propertyId })
              }
              data={properties.map((p) => ({ value: p.id, label: p.name }))}
              style={{ flex: 1 }}
            />
            <SegmentedControl
              size="xs"
              value={sort.direction}
              onChange={(d) =>
                setAt(i, { ...sort, direction: d as SortDirection })
              }
              data={[
                { value: "asc", label: t("Asc") },
                { value: "desc", label: t("Desc") },
              ]}
            />
            <ActionIcon
              size="sm"
              variant="subtle"
              color="red"
              aria-label={t("Remove sort")}
              onClick={() => removeAt(i)}
            >
              <IconTrash size={14} />
            </ActionIcon>
          </Group>
        ))}

        <Group>
          <Button
            size="compact-xs"
            variant="subtle"
            leftSection={<IconPlus size={12} />}
            disabled={!firstUnused || sorts.length >= properties.length}
            onClick={add}
          >
            {t("Add sort")}
          </Button>
        </Group>
      </Stack>
    </Box>
  );
}
