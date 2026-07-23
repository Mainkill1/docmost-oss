import { Alert, Stack, Text } from "@mantine/core";
import { IconRoute } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { IPageRestrictionInfo } from "@/features/page-permission/types/page-permission.types.ts";
import {
  describeAccessState,
  describeViewerAccess,
} from "@/features/page-permission/utils/describe-access.ts";

interface EffectiveAccessSummaryProps {
  info: IPageRestrictionInfo;
}

/**
 * Differentiation (feature 8): a legible "effective permissions" resolver.
 * Instead of only rendering toggles, we state the page's access *state* and the
 * concrete *reason* the current viewer has their access — so the layered
 * inheritance model is self-explanatory at a glance.
 */
export function EffectiveAccessSummary({ info }: EffectiveAccessSummaryProps) {
  const { t } = useTranslation();
  const ancestorTitle = info.inheritedFrom?.title ?? undefined;

  return (
    <Alert
      variant="light"
      color="gray"
      icon={<IconRoute size={18} />}
      p="sm"
    >
      <Stack gap={2}>
        <Text size="sm">{describeAccessState(info, t, ancestorTitle)}</Text>
        <Text size="sm" fw={500}>
          {describeViewerAccess(info, t)}
        </Text>
      </Stack>
    </Alert>
  );
}
