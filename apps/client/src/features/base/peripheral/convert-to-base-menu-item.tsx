import { Menu } from "@mantine/core";
import { IconTable } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { useHasFeature, Feature } from "@/lib/features";
import { useConvertToBaseMutation } from "./use-base-peripheral";

interface ConvertToBaseMenuItemProps {
  /** the page to convert. */
  pageId: string;
  /** already a base — the item hides itself (a base can't be re-converted). */
  isBase?: boolean;
  /** only offer conversion where the caller can edit the page. */
  canEdit?: boolean;
}

/**
 * Bases — "Convert to base" page action (Work Unit J).
 *
 * A `Menu.Item` for the page `...` menu that turns an ordinary page into a base
 * in place (`/bases/convert`) and navigates to the base route. Named export so
 * it can be dropped into the existing space-tree page menu. Hidden for pages
 * that are already bases, for read-only rows, and when the bases feature is not
 * available in this build (mirrors the base-create gating elsewhere).
 */
export function ConvertToBaseMenuItem({
  pageId,
  isBase = false,
  canEdit = true,
}: ConvertToBaseMenuItemProps) {
  const { t } = useTranslation();
  const hasBases = useHasFeature(Feature.BASES);
  const convert = useConvertToBaseMutation();

  if (isBase || !canEdit || !hasBases) return null;

  return (
    <Menu.Item
      leftSection={<IconTable size={16} />}
      disabled={convert.isPending}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        convert.mutate({ pageId });
      }}
    >
      {t("Convert to base")}
    </Menu.Item>
  );
}
