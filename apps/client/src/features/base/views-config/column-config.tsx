import React, { useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  ActionIcon,
  Box,
  Group,
  NumberInput,
  Stack,
  Switch,
  Text,
} from "@mantine/core";
import { IconChevronDown, IconChevronUp } from "@tabler/icons-react";
import type {
  IBase,
  IBaseProperty,
  IBaseViewConfig,
} from "@/features/base/types/base.types";

/**
 * Bases — column visibility / order / width editor (Work Unit G).
 *
 * Writes `propertyOrder`, `visiblePropertyIds`, `hiddenPropertyIds` and (table)
 * `propertyWidths`. Unlike filter/sort — which are per-user *drafts* — column
 * layout is a structural property of the shared view (the frozen `ViewDraft`
 * only carries filter+sorts), so the toolbar persists these directly via
 * `updateView`. `onChange` receives a shallow config patch.
 */

interface ColumnConfigProps {
  base: IBase;
  config: IBaseViewConfig;
  /** true for table views (exposes the per-column width control). */
  showWidths?: boolean;
  onChange: (patch: Partial<IBaseViewConfig>) => void;
}

function byPosition(a: IBaseProperty, b: IBaseProperty): number {
  return a.position < b.position ? -1 : a.position > b.position ? 1 : 0;
}

export function ColumnConfig({
  base,
  config,
  showWidths = true,
  onChange,
}: ColumnConfigProps) {
  const { t } = useTranslation();

  const byId = useMemo(
    () => new Map(base.properties.map((p) => [p.id, p])),
    [base.properties],
  );

  // Effective order: stored propertyOrder (filtered to live props) + any props
  // not yet in it (appended in schema/position order).
  const order = useMemo(() => {
    const stored = (config.propertyOrder ?? []).filter((id) => byId.has(id));
    const seen = new Set(stored);
    const rest = [...base.properties]
      .sort(byPosition)
      .map((p) => p.id)
      .filter((id) => !seen.has(id));
    return [...stored, ...rest];
  }, [config.propertyOrder, base.properties, byId]);

  const hidden = useMemo(
    () => new Set(config.hiddenPropertyIds ?? []),
    [config.hiddenPropertyIds],
  );
  const widths = config.propertyWidths ?? {};

  /** Emit a consistent patch from a next order + next hidden set. */
  const emit = (
    nextOrder: string[],
    nextHidden: Set<string>,
    nextWidths?: Record<string, number>,
  ) => {
    const visible = nextOrder.filter((id) => !nextHidden.has(id));
    const patch: Partial<IBaseViewConfig> = {
      propertyOrder: nextOrder,
      visiblePropertyIds: visible,
      hiddenPropertyIds: nextOrder.filter((id) => nextHidden.has(id)),
    };
    if (nextWidths) patch.propertyWidths = nextWidths;
    onChange(patch);
  };

  const toggleVisible = (id: string, visible: boolean) => {
    const next = new Set(hidden);
    if (visible) next.delete(id);
    else next.add(id);
    emit(order, next);
  };

  const move = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= order.length) return;
    const next = [...order];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    emit(next, hidden);
  };

  const setWidth = (id: string, width: number | undefined) => {
    const next = { ...widths };
    if (width == null || Number.isNaN(width)) delete next[id];
    else next[id] = width;
    emit(order, hidden, next);
  };

  return (
    <Box miw={280} maw={420}>
      <Stack gap={4}>
        {order.map((id, i) => {
          const property = byId.get(id);
          if (!property) return null;
          const isVisible = !hidden.has(id);
          return (
            <Group key={id} gap="xs" wrap="nowrap" align="center">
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
                  disabled={i === order.length - 1}
                  aria-label={t("Move down")}
                  onClick={() => move(i, 1)}
                >
                  <IconChevronDown size={12} />
                </ActionIcon>
              </Stack>
              <Text size="sm" style={{ flex: 1 }} lineClamp={1}>
                {property.name}
                {property.isPrimary && (
                  <Text span size="xs" c="dimmed">
                    {" "}
                    ({t("primary")})
                  </Text>
                )}
              </Text>
              {showWidths && (
                <NumberInput
                  size="xs"
                  w={78}
                  min={40}
                  step={10}
                  placeholder={t("Width")}
                  value={widths[id] ?? ""}
                  onChange={(v) =>
                    setWidth(id, v === "" || v == null ? undefined : Number(v))
                  }
                />
              )}
              <Switch
                size="xs"
                checked={isVisible}
                // The primary (title) column stays visible.
                disabled={property.isPrimary}
                aria-label={t("Toggle column")}
                onChange={(e) => toggleVisible(id, e.currentTarget.checked)}
              />
            </Group>
          );
        })}
      </Stack>
    </Box>
  );
}
