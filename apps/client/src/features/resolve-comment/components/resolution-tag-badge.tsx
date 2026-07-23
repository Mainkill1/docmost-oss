import { Badge } from "@mantine/core";
import { useTranslation } from "react-i18next";
import {
  RESOLUTION_TAGS,
  ResolutionTag,
} from "@/features/resolve-comment/types";

interface ResolutionTagBadgeProps {
  tag: ResolutionTag;
  size?: string;
}

/** Small colored badge rendering a resolution decision tag (synthesis §4). */
export function ResolutionTagBadge({
  tag,
  size = "xs",
}: ResolutionTagBadgeProps) {
  const { t } = useTranslation();
  const meta = RESOLUTION_TAGS.find((m) => m.value === tag);
  if (!meta) return null;
  return (
    <Badge size={size} variant="light" color={meta.color}>
      {t(meta.labelKey)}
    </Badge>
  );
}

export default ResolutionTagBadge;
