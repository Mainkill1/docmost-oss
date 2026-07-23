import { useMemo, useState } from "react";
import {
  ActionIcon,
  Group,
  Select,
  Stack,
  Text,
  Tooltip,
} from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { IconX } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { CustomAvatar } from "@/components/ui/custom-avatar.tsx";
import { useSearchSuggestionsQuery } from "@/features/search/queries/search-query.ts";
import { IUser } from "@/features/user/types/user.types.ts";
import { Verifier } from "@/features/page-verification/types";
import { MAX_VERIFIERS } from "@/features/page-verification/utils/expiration";

interface VerifierPickerProps {
  value: Verifier[];
  onChange: (verifiers: Verifier[]) => void;
  /** When false, the add-picker and remove buttons are hidden (read-only). */
  editable?: boolean;
  max?: number;
}

/**
 * Add/remove reviewers. Reuses the shared user search-suggestions endpoint
 * (users only). Caps at `max`, hides the picker once the cap is reached, and
 * ignores duplicate additions.
 */
export function VerifierPicker({
  value,
  onChange,
  editable = true,
  max = MAX_VERIFIERS,
}: VerifierPickerProps) {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const [debounced] = useDebouncedValue(search, 300);
  const { data: suggestions } = useSearchSuggestionsQuery({
    query: debounced,
    includeUsers: true,
    includeGroups: false,
  });

  const selectedIds = useMemo(
    () => new Set(value.map((v) => v.id)),
    [value],
  );

  const options = useMemo(() => {
    const users = (suggestions?.users ?? []) as IUser[];
    return users
      .filter((u) => u && !selectedIds.has(u.id))
      .map((u) => ({
        value: u.id,
        label: u.name || u.email,
        email: u.email,
        avatarUrl: u.avatarUrl,
      }));
  }, [suggestions, selectedIds]);

  const atCap = value.length >= max;

  function handleAdd(userId: string | null) {
    if (!userId || selectedIds.has(userId)) return;
    const users = (suggestions?.users ?? []) as IUser[];
    const user = users.find((u) => u.id === userId);
    if (!user) return;
    onChange([
      ...value,
      {
        id: user.id,
        name: user.name || user.email,
        email: user.email,
        avatarUrl: user.avatarUrl,
      },
    ]);
    setSearch("");
  }

  function handleRemove(userId: string) {
    onChange(value.filter((v) => v.id !== userId));
  }

  return (
    <Stack gap="xs">
      <Text size="sm" fw={500}>
        {t("Verifiers")}
      </Text>

      {value.length > 0 && (
        <Stack gap={4}>
          {value.map((v) => (
            <Group key={v.id} justify="space-between" wrap="nowrap">
              <Group gap="xs" wrap="nowrap">
                <CustomAvatar avatarUrl={v.avatarUrl} name={v.name} size={26} />
                <div>
                  <Text size="sm" lineClamp={1}>
                    {v.name}
                  </Text>
                  {v.email && (
                    <Text size="xs" c="dimmed" lineClamp={1}>
                      {v.email}
                    </Text>
                  )}
                </div>
              </Group>
              {editable && (
                <Tooltip label={t("Remove")} withArrow>
                  <ActionIcon
                    variant="subtle"
                    color="gray"
                    onClick={() => handleRemove(v.id)}
                    aria-label={t("Remove this verifier")}
                  >
                    <IconX size={16} />
                  </ActionIcon>
                </Tooltip>
              )}
            </Group>
          ))}
        </Stack>
      )}

      {editable && !atCap && (
        <Select
          data={options}
          value={null}
          searchable
          clearable={false}
          placeholder={t("Find someone to add")}
          nothingFoundMessage={
            debounced ? t("No one matches that") : undefined
          }
          searchValue={search}
          onSearchChange={setSearch}
          filter={({ options }) => options}
          onChange={handleAdd}
          maxDropdownHeight={260}
          comboboxProps={{ withinPortal: true }}
        />
      )}

      {atCap && (
        <Text size="xs" c="dimmed">
          {t("You can add up to {{count}} verifiers", { count: max })}
        </Text>
      )}
    </Stack>
  );
}
