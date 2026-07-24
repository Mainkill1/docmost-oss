import { Badge, Loader, Tooltip } from "@mantine/core";
import { useTranslation } from "react-i18next";
import type { IBaseProperty } from "@/features/base/types/base.types";

/**
 * Bases — column-header "converting" badge (Work Unit — property UI).
 *
 * A type-conversion job (Unit H) rewrites every row's cell for a property in the
 * background. While it runs the property carries a `pendingType`; the server
 * clears it and emits `base:schema:bumped`, which the realtime reconciler turns
 * into a base-info invalidation. A fresh info fetch then returns
 * `pendingType: null` and this badge disappears — no local timer needed.
 */
export function ConvertingBadge({ property }: { property: IBaseProperty }) {
  const { t } = useTranslation();
  if (!property.pendingType) return null;
  return (
    <Tooltip
      label={t("Converting values to {{type}}…", { type: property.pendingType })}
      withArrow
    >
      <Badge
        size="xs"
        variant="light"
        color="yellow"
        leftSection={<Loader size={8} color="yellow" />}
        styles={{ root: { textTransform: "none" } }}
      >
        {t("Converting…")}
      </Badge>
    </Tooltip>
  );
}
