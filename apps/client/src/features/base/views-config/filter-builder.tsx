import React, { useMemo } from "react";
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
import { IconPlus, IconTrash } from "@tabler/icons-react";
import type {
  FilterCondition,
  FilterGroup,
  FilterNode,
  FilterOperator,
  IBase,
  IBaseProperty,
} from "@/features/base/types/base.types";
import { getFieldDescriptor } from "@/features/base/registry/field-registry";
import { FilterValueInput } from "./filter-value-input";
import {
  defaultOperator,
  emptyRootGroup,
  isFilterGroup,
  newCondition,
  operatorLabel,
  toRootGroup,
} from "./filter-utils";

/**
 * Bases — nested AND/OR filter tree editor (Work Unit G).
 *
 * The builder always edits a root *group*; an incoming bare condition is
 * wrapped. Editing is immutable subtree replacement: each group renders its
 * children and rebuilds its `children` array on any change, bubbling the new
 * subtree to its parent. Emitting `null` signals "cleared" (no conditions) so
 * the caller can drop the filter; otherwise it emits the root group.
 */

interface FilterBuilderProps {
  base: IBase;
  value: FilterNode | undefined;
  /** null = cleared (no conditions); group = the edited tree. */
  onChange: (node: FilterNode | null) => void;
}

export function FilterBuilder({ base, value, onChange }: FilterBuilderProps) {
  const { t } = useTranslation();
  const properties = base.properties;
  const root = useMemo(() => toRootGroup(value), [value]);

  const emit = (group: FilterGroup) => {
    onChange(group.children.length === 0 ? null : group);
  };

  if (properties.length === 0) {
    return (
      <Text size="sm" c="dimmed">
        {t("This base has no fields to filter by.")}
      </Text>
    );
  }

  return (
    <Box miw={340} maw={560}>
      <GroupEditor
        group={root}
        properties={properties}
        depth={0}
        onChange={emit}
        onRemove={() => onChange(null)}
      />
    </Box>
  );
}

// ---------------------------------------------------------------------------
// Group editor (recursive)
// ---------------------------------------------------------------------------

interface GroupEditorProps {
  group: FilterGroup;
  properties: IBaseProperty[];
  depth: number;
  onChange: (group: FilterGroup) => void;
  /** remove this whole group from its parent (root has no-op / clear). */
  onRemove: () => void;
}

function GroupEditor({
  group,
  properties,
  depth,
  onChange,
  onRemove,
}: GroupEditorProps) {
  const { t } = useTranslation();

  const setChild = (index: number, child: FilterNode) =>
    onChange({
      ...group,
      children: group.children.map((c, i) => (i === index ? child : c)),
    });

  const removeChild = (index: number) =>
    onChange({
      ...group,
      children: group.children.filter((_, i) => i !== index),
    });

  const addCondition = () =>
    onChange({
      ...group,
      children: [...group.children, newCondition(properties[0])],
    });

  const addGroup = () =>
    onChange({
      ...group,
      children: [...group.children, emptyRootGroup()],
    });

  const setOp = (op: "and" | "or") => onChange({ ...group, op });

  return (
    <Stack
      gap="xs"
      p={depth > 0 ? "xs" : 0}
      style={
        depth > 0
          ? {
              border: "1px solid var(--mantine-color-default-border)",
              borderRadius: "var(--mantine-radius-sm)",
            }
          : undefined
      }
    >
      <Group justify="space-between" wrap="nowrap">
        {group.children.length > 1 ? (
          <SegmentedControl
            size="xs"
            value={group.op}
            onChange={(v) => setOp(v as "and" | "or")}
            data={[
              { value: "and", label: t("All") },
              { value: "or", label: t("Any") },
            ]}
          />
        ) : (
          <Text size="xs" c="dimmed">
            {t("Where")}
          </Text>
        )}
        {depth > 0 && (
          <ActionIcon
            size="sm"
            variant="subtle"
            color="red"
            aria-label={t("Remove group")}
            onClick={onRemove}
          >
            <IconTrash size={14} />
          </ActionIcon>
        )}
      </Group>

      {group.children.map((child, i) =>
        isFilterGroup(child) ? (
          <GroupEditor
            key={i}
            group={child}
            properties={properties}
            depth={depth + 1}
            onChange={(g) => setChild(i, g)}
            onRemove={() => removeChild(i)}
          />
        ) : (
          <ConditionEditor
            key={i}
            condition={child}
            properties={properties}
            onChange={(c) => setChild(i, c)}
            onRemove={() => removeChild(i)}
          />
        ),
      )}

      <Group gap="xs">
        <Button
          size="compact-xs"
          variant="subtle"
          leftSection={<IconPlus size={12} />}
          onClick={addCondition}
        >
          {t("Add condition")}
        </Button>
        {depth < 3 && (
          <Button
            size="compact-xs"
            variant="subtle"
            color="gray"
            leftSection={<IconPlus size={12} />}
            onClick={addGroup}
          >
            {t("Add group")}
          </Button>
        )}
      </Group>
    </Stack>
  );
}

// ---------------------------------------------------------------------------
// Condition editor (property + operator + value)
// ---------------------------------------------------------------------------

interface ConditionEditorProps {
  condition: FilterCondition;
  properties: IBaseProperty[];
  onChange: (condition: FilterCondition) => void;
  onRemove: () => void;
}

function ConditionEditor({
  condition,
  properties,
  onChange,
  onRemove,
}: ConditionEditorProps) {
  const { t } = useTranslation();

  const property =
    properties.find((p) => p.id === condition.propertyId) ?? properties[0];
  const operators = getFieldDescriptor(property.type).supportedOperators;

  const changeProperty = (propertyId: string | null) => {
    const next = properties.find((p) => p.id === propertyId);
    if (!next) return;
    // Reset operator + value to a valid default for the new property type.
    onChange({
      propertyId: next.id,
      op: defaultOperator(next),
      value: undefined,
    });
  };

  const changeOperator = (op: string | null) => {
    if (!op) return;
    // Value arity may change with the operator; clear the staged value.
    onChange({ ...condition, op: op as FilterOperator, value: undefined });
  };

  return (
    <Group gap="xs" align="flex-start" wrap="nowrap">
      <Select
        size="xs"
        searchable
        value={property.id}
        onChange={changeProperty}
        data={properties.map((p) => ({ value: p.id, label: p.name }))}
        style={{ width: 130, flexShrink: 0 }}
      />
      <Select
        size="xs"
        value={condition.op}
        onChange={changeOperator}
        data={operators.map((op) => ({
          value: op,
          label: operatorLabel(op, t),
        }))}
        style={{ width: 130, flexShrink: 0 }}
      />
      <FilterValueInput
        property={property}
        op={condition.op}
        value={condition.value}
        onChange={(v) => onChange({ ...condition, value: v })}
      />
      <ActionIcon
        size="sm"
        variant="subtle"
        color="red"
        aria-label={t("Remove condition")}
        onClick={onRemove}
      >
        <IconTrash size={14} />
      </ActionIcon>
    </Group>
  );
}
