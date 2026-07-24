import React from "react";
import { useTranslation } from "react-i18next";
import {
  Badge,
  Button,
  Group,
  Popover,
  ScrollArea,
} from "@mantine/core";
import {
  IconArrowsSort,
  IconColumns,
  IconFilter,
} from "@tabler/icons-react";
import type { IBase, IBaseView } from "@/features/base/types/base.types";
import { useUpdateViewMutation } from "@/features/base/queries/use-base-mutations";
import { FilterBuilder } from "./filter-builder";
import { SortConfig } from "./sort-config";
import { ColumnConfig } from "./column-config";
import { useViewDraft } from "./use-view-draft";
import { countConditions } from "./filter-utils";

/**
 * Bases — views toolbar (Work Unit G).
 *
 * Composes Filter / Sort / Column controls as popovers. Filter and Sort edit
 * the per-user *draft* (via `useViewDraft`) so exploration never mutates the
 * shared view; the draft banner offers to persist or discard. Column layout is
 * structural (not part of the frozen draft) and is written straight to the view
 * via `updateView`.
 */

interface BaseToolbarProps {
  base: IBase;
  view: IBaseView;
}

export function BaseToolbar({ base, view }: BaseToolbarProps) {
  const { t } = useTranslation();
  const { filter, sorts, setFilter, setSorts } = useViewDraft(base, view);
  const updateView = useUpdateViewMutation(base.pageId);

  const canEdit = base.permissions?.canEdit ?? false;
  const filterCount = countConditions(filter);
  const sortCount = sorts?.length ?? 0;
  const hiddenCount = view.config.hiddenPropertyIds?.length ?? 0;
  const isTable = view.type === "table";

  return (
    <Group gap="xs" wrap="nowrap">
      {/* Filter */}
      <Popover position="bottom-end" withArrow shadow="md" trapFocus>
        <Popover.Target>
          <Button
            size="compact-sm"
            variant={filterCount > 0 ? "light" : "subtle"}
            leftSection={<IconFilter size={14} />}
            rightSection={
              filterCount > 0 ? (
                <Badge size="xs" variant="filled" circle>
                  {filterCount}
                </Badge>
              ) : undefined
            }
          >
            {t("Filter")}
          </Button>
        </Popover.Target>
        <Popover.Dropdown>
          <ScrollArea.Autosize mah={420} type="auto">
            <FilterBuilder base={base} value={filter} onChange={setFilter} />
          </ScrollArea.Autosize>
        </Popover.Dropdown>
      </Popover>

      {/* Sort */}
      <Popover position="bottom-end" withArrow shadow="md" trapFocus>
        <Popover.Target>
          <Button
            size="compact-sm"
            variant={sortCount > 0 ? "light" : "subtle"}
            leftSection={<IconArrowsSort size={14} />}
            rightSection={
              sortCount > 0 ? (
                <Badge size="xs" variant="filled" circle>
                  {sortCount}
                </Badge>
              ) : undefined
            }
          >
            {t("Sort")}
          </Button>
        </Popover.Target>
        <Popover.Dropdown>
          <ScrollArea.Autosize mah={420} type="auto">
            <SortConfig base={base} value={sorts} onChange={setSorts} />
          </ScrollArea.Autosize>
        </Popover.Dropdown>
      </Popover>

      {/* Columns (writes the shared view directly; editors only) */}
      {canEdit && (
        <Popover position="bottom-end" withArrow shadow="md" trapFocus>
          <Popover.Target>
            <Button
              size="compact-sm"
              variant={hiddenCount > 0 ? "light" : "subtle"}
              leftSection={<IconColumns size={14} />}
              rightSection={
                hiddenCount > 0 ? (
                  <Badge size="xs" variant="filled" circle>
                    {hiddenCount}
                  </Badge>
                ) : undefined
              }
            >
              {t("Columns")}
            </Button>
          </Popover.Target>
          <Popover.Dropdown>
            <ScrollArea.Autosize mah={420} type="auto">
              <ColumnConfig
                base={base}
                config={view.config}
                showWidths={isTable}
                onChange={(patch) =>
                  updateView.mutate({ viewId: view.id, config: patch })
                }
              />
            </ScrollArea.Autosize>
          </Popover.Dropdown>
        </Popover>
      )}
    </Group>
  );
}
