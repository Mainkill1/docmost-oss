import { Badge, BadgeProps } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { TemplateTier } from "@/features/template/types/template.types.ts";

interface TemplateScopeBadgeProps extends Omit<BadgeProps, "children"> {
  tier: TemplateTier;
  /** Concrete space name; shown instead of the generic tier word when known. */
  spaceName?: string;
}

const TIER_COLOR: Record<TemplateTier, string> = {
  personal: "grape",
  space: "blue",
  global: "teal",
};

/**
 * Renders a template's reach as one of our three tiers (personal / space /
 * global). The colour encodes the promotion ladder so the gallery reads as a
 * single system rather than a flat global-vs-space split.
 */
export function TemplateScopeBadge({
  tier,
  spaceName,
  ...rest
}: TemplateScopeBadgeProps) {
  const { t } = useTranslation();
  const label =
    tier === "global"
      ? t("Global")
      : (spaceName ?? (tier === "personal" ? t("Personal") : t("Space")));

  return (
    <Badge
      variant="light"
      color={TIER_COLOR[tier]}
      radius="sm"
      size="sm"
      {...rest}
    >
      {label}
    </Badge>
  );
}
