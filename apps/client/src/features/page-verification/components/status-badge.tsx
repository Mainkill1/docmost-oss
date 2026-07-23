import { Badge } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { VerificationStatus } from "@/features/page-verification/types";
import { getStatusMeta } from "@/features/page-verification/utils/status-meta";

interface VerificationStatusBadgeProps {
  status: VerificationStatus;
  /** "header" uses the indicator palette, "settings" the table palette. */
  palette?: "header" | "settings";
  size?: string;
}

/** A colored status pill. Palette differs between the header and the table. */
export function VerificationStatusBadge({
  status,
  palette = "settings",
  size = "sm",
}: VerificationStatusBadgeProps) {
  const { t } = useTranslation();
  const meta = getStatusMeta(status);
  if (status === "none") return null;

  const color = palette === "header" ? meta.header : meta.badge;
  return (
    <Badge color={color} variant="light" size={size} radius="sm">
      {t(meta.labelKey)}
    </Badge>
  );
}
