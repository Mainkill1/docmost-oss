import { useState } from "react";
import { Button, Group, Select } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { MultiMemberSelect } from "@/features/space/components/multi-member-select.tsx";
import { useAddPagePermissionMutation } from "@/features/page-permission/queries/page-permission-query.ts";
import {
  DEFAULT_PAGE_ROLE,
  pagePermissionRoleOptions,
} from "@/features/page-permission/data/role-options.ts";
import { toMemberIdPayload } from "@/features/page-permission/utils/member-utils.ts";
import { PageAccessRole } from "@/features/page-permission/types/page-permission.types.ts";

interface AddMembersRowProps {
  pageId: string;
}

/**
 * Multi-select of users/groups + role dropdown + Add. Reuses the shared member
 * picker (which emits `user-`/`group-` prefixed values); the prefix is split
 * off before sending, and the empty side (users or groups) is omitted.
 */
export function AddMembersRow({ pageId }: AddMembersRowProps) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState<string[]>([]);
  const [role, setRole] = useState<PageAccessRole>(DEFAULT_PAGE_ROLE);
  const addMutation = useAddPagePermissionMutation();

  const canSubmit = selected.length > 0 && !addMutation.isPending;

  const handleAdd = () => {
    if (selected.length === 0) return;
    addMutation.mutate(
      { pageId, role, ...toMemberIdPayload(selected) },
      { onSuccess: () => setSelected([]) },
    );
  };

  return (
    <Group align="flex-end" gap="xs" wrap="nowrap">
      <div style={{ flex: 1, minWidth: 0 }}>
        <MultiMemberSelect value={selected} onChange={setSelected} />
      </div>
      <Select
        label={t("Role")}
        w={140}
        data={pagePermissionRoleOptions.map((option) => ({
          value: option.value,
          label: t(option.label),
        }))}
        value={role}
        onChange={(value) => value && setRole(value as PageAccessRole)}
        allowDeselect={false}
        variant="filled"
      />
      <Button onClick={handleAdd} disabled={!canSubmit} loading={addMutation.isPending}>
        {t("Add")}
      </Button>
    </Group>
  );
}
