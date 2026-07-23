import { useMemo } from "react";
import { Select } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { useGetSpacesQuery } from "@/features/space/queries/space-query.ts";
import { useTemplatePermissions } from "@/features/template/hooks/use-template-permissions.ts";

/** Sentinel option value that maps to the Global scope (spaceId = null). */
export const GLOBAL_SCOPE_VALUE = "__global__";

interface TemplateScopeSelectProps {
  /** `null` ⇒ Global; a space id ⇒ that space. */
  value: string | null;
  onChange: (spaceId: string | null) => void;
  label?: string;
  disabled?: boolean;
  autoFocus?: boolean;
}

/**
 * Scope picker used by both the create modal (§2.3) and the editor settings
 * popover (§2.4). Members see only the spaces they belong to; admins
 * additionally get the "Global" option. Options are ordered along our
 * promotion ladder — personal spaces first, then shared spaces, then Global —
 * so scope reads as a tier you climb rather than a flat list.
 */
export function TemplateScopeSelect({
  value,
  onChange,
  label,
  disabled,
  autoFocus,
}: TemplateScopeSelectProps) {
  const { t } = useTranslation();
  const { canUseGlobalScope } = useTemplatePermissions();
  const { data: spaces } = useGetSpacesQuery({ limit: 100 });

  const options = useMemo(() => {
    const spaceItems = (spaces?.items ?? [])
      .slice()
      .sort((a, b) => {
        // personal spaces bubble to the top of the ladder
        if (!!a.isPersonal !== !!b.isPersonal) return a.isPersonal ? -1 : 1;
        return a.name.localeCompare(b.name);
      })
      .map((s) => ({ value: s.id, label: s.name }));

    return canUseGlobalScope
      ? [...spaceItems, { value: GLOBAL_SCOPE_VALUE, label: t("Global") }]
      : spaceItems;
  }, [spaces?.items, canUseGlobalScope, t]);

  return (
    <Select
      label={label ?? t("Scope")}
      placeholder={t("Select a scope")}
      data={options}
      value={value ?? (canUseGlobalScope ? GLOBAL_SCOPE_VALUE : null)}
      onChange={(v) => onChange(v === GLOBAL_SCOPE_VALUE ? null : v)}
      searchable
      disabled={disabled}
      autoFocus={autoFocus}
      comboboxProps={{ withinPortal: true }}
      nothingFoundMessage={t("No spaces found")}
    />
  );
}
