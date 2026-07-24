/**
 * Shared choice editor (Unit F2) — ConfigUI body for select / status / multiSelect.
 *
 * Edits `typeOptions.choices` (id/name/color/optional category), `choiceOrder`
 * (stable id order) and `disableColors`. Supports add / rename / recolor /
 * reorder / delete, all keyed by stable choice ids. Status passes
 * `withCategory` to expose the todo/inProgress/complete lane category.
 *
 * Low-overhead: reorder is up/down buttons (no DnD dependency); state lives in
 * the parent `typeOptions` and is pushed up via `onChange`.
 */

import React, { useState } from "react";
import {
  ActionIcon,
  Box,
  Button,
  Group,
  Popover,
  Select,
  Stack,
  Switch,
  TextInput,
  Tooltip,
} from "@mantine/core";
import {
  IconChevronDown,
  IconChevronUp,
  IconPlus,
  IconTrash,
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import type {
  IBaseChoice,
  IBaseTypeOptions,
} from "@/features/base/types/base.types";
import { ChoiceColorPicker } from "./choice-chip";
import { orderedChoices, pickChoiceColor, shortId } from "./util";

type Category = NonNullable<IBaseChoice["category"]>;

const CATEGORY_OPTIONS: { value: Category; label: string }[] = [
  { value: "todo", label: "To do" },
  { value: "inProgress", label: "In progress" },
  { value: "complete", label: "Complete" },
];

interface ChoiceEditorProps {
  typeOptions: IBaseTypeOptions;
  onChange: (typeOptions: IBaseTypeOptions) => void;
  /** status: expose the lane category selector on each choice. */
  withCategory?: boolean;
}

export function ChoiceEditor({
  typeOptions,
  onChange,
  withCategory,
}: ChoiceEditorProps) {
  const { t } = useTranslation();
  const [draftName, setDraftName] = useState("");

  const choices = orderedChoices(typeOptions.choices, typeOptions.choiceOrder);

  /** Persist a new choice array, keeping choiceOrder in sync. */
  const commit = (next: IBaseChoice[]) => {
    onChange({
      ...typeOptions,
      choices: next,
      choiceOrder: next.map((c) => c.id),
    });
  };

  const addChoice = () => {
    const name = draftName.trim();
    if (!name) return;
    const choice: IBaseChoice = {
      id: shortId(),
      name,
      color: pickChoiceColor(choices.length + name.length),
      ...(withCategory ? { category: "todo" as Category } : {}),
    };
    commit([...choices, choice]);
    setDraftName("");
  };

  const patchChoice = (id: string, patch: Partial<IBaseChoice>) =>
    commit(choices.map((c) => (c.id === id ? { ...c, ...patch } : c)));

  const removeChoice = (id: string) =>
    commit(choices.filter((c) => c.id !== id));

  const move = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= choices.length) return;
    const next = choices.slice();
    [next[index], next[target]] = [next[target], next[index]];
    commit(next);
  };

  return (
    <Stack gap="xs">
      <Switch
        label={t("Disable colors")}
        checked={!!typeOptions.disableColors}
        onChange={(e) =>
          onChange({ ...typeOptions, disableColors: e.currentTarget.checked })
        }
      />

      <Stack gap={6}>
        {choices.map((choice, index) => (
          <ChoiceRow
            key={choice.id}
            choice={choice}
            index={index}
            count={choices.length}
            disableColors={!!typeOptions.disableColors}
            withCategory={withCategory}
            onRename={(name) => patchChoice(choice.id, { name })}
            onRecolor={(color) => patchChoice(choice.id, { color })}
            onCategory={(category) => patchChoice(choice.id, { category })}
            onRemove={() => removeChoice(choice.id)}
            onMove={(dir) => move(index, dir)}
          />
        ))}
        {choices.length === 0 && (
          <Box c="dimmed" fz="sm">
            {t("No options yet")}
          </Box>
        )}
      </Stack>

      <Group gap="xs" wrap="nowrap">
        <TextInput
          flex={1}
          size="xs"
          placeholder={t("Add an option")}
          value={draftName}
          onChange={(e) => setDraftName(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addChoice();
            }
          }}
        />
        <Button
          size="xs"
          variant="light"
          leftSection={<IconPlus size={14} />}
          onClick={addChoice}
          disabled={!draftName.trim()}
        >
          {t("Add")}
        </Button>
      </Group>
    </Stack>
  );
}

interface ChoiceRowProps {
  choice: IBaseChoice;
  index: number;
  count: number;
  disableColors: boolean;
  withCategory?: boolean;
  onRename: (name: string) => void;
  onRecolor: (color: string) => void;
  onCategory: (category: Category) => void;
  onRemove: () => void;
  onMove: (dir: -1 | 1) => void;
}

function ChoiceRow({
  choice,
  index,
  count,
  disableColors,
  withCategory,
  onRename,
  onRecolor,
  onCategory,
  onRemove,
  onMove,
}: ChoiceRowProps) {
  const { t } = useTranslation();
  const [colorOpen, setColorOpen] = useState(false);

  return (
    <Group gap={4} wrap="nowrap" align="center">
      <Stack gap={0}>
        <ActionIcon
          size="xs"
          variant="subtle"
          disabled={index === 0}
          onClick={() => onMove(-1)}
          aria-label={t("Move up")}
        >
          <IconChevronUp size={12} />
        </ActionIcon>
        <ActionIcon
          size="xs"
          variant="subtle"
          disabled={index === count - 1}
          onClick={() => onMove(1)}
          aria-label={t("Move down")}
        >
          <IconChevronDown size={12} />
        </ActionIcon>
      </Stack>

      {!disableColors && (
        <Popover opened={colorOpen} onChange={setColorOpen} withArrow position="bottom-start">
          <Popover.Target>
            <ActionIcon
              size="sm"
              radius="xl"
              variant="filled"
              color={choice.color || "gray"}
              onClick={() => setColorOpen((o) => !o)}
              aria-label={t("Choose color")}
            />
          </Popover.Target>
          <Popover.Dropdown p={4}>
            <ChoiceColorPicker
              value={choice.color}
              onChange={(c) => {
                onRecolor(c);
                setColorOpen(false);
              }}
            />
          </Popover.Dropdown>
        </Popover>
      )}

      <TextInput
        flex={1}
        size="xs"
        value={choice.name}
        onChange={(e) => onRename(e.currentTarget.value)}
      />

      {withCategory && (
        <Select
          size="xs"
          w={130}
          data={CATEGORY_OPTIONS.map((o) => ({
            value: o.value,
            label: t(o.label),
          }))}
          value={choice.category ?? "todo"}
          onChange={(v) => v && onCategory(v as Category)}
          allowDeselect={false}
          comboboxProps={{ withinPortal: true }}
        />
      )}

      <Tooltip label={t("Delete option")} withArrow>
        <ActionIcon
          size="sm"
          variant="subtle"
          color="red"
          onClick={onRemove}
          aria-label={t("Delete option")}
        >
          <IconTrash size={14} />
        </ActionIcon>
      </Tooltip>
    </Group>
  );
}
