import { Badge, Group, Text, Tooltip } from "@mantine/core";
import { useTranslation } from "react-i18next";
import {
  groupScopesByResource,
  isReadOnly,
} from "@/features/api-key/utils/api-key.utils.ts";

interface ApiKeyScopeBadgesProps {
  scopes: string[];
  /** When true, collapse to a single "Read-only / Full access" summary chip. */
  compact?: boolean;
}

const ACTION_COLOR: Record<string, string> = {
  read: "gray",
  write: "orange",
  delete: "red",
  create: "teal",
};

/**
 * Renders the flat server scope strings as a legible capability × resource
 * view: one chip per resource, each carrying its action verbs colour-coded by
 * risk (read = quiet grey, write = orange). This is the client-side seed of our
 * two-axis scope model — we make the existing scopes *readable* even though the
 * server only stores flat `"resource:action"` strings today.
 */
export function ApiKeyScopeBadges({ scopes, compact }: ApiKeyScopeBadgesProps) {
  const { t } = useTranslation();

  if (!scopes?.length) {
    return (
      <Text size="xs" c="dimmed">
        {t("Default access")}
      </Text>
    );
  }

  const readOnly = isReadOnly(scopes);

  if (compact) {
    return (
      <Tooltip label={scopes.join(", ")} withArrow>
        <Badge
          size="sm"
          variant="light"
          color={readOnly ? "gray" : "orange"}
          style={{ cursor: "default" }}
        >
          {readOnly ? t("Read-only") : t("Full access")}
        </Badge>
      </Tooltip>
    );
  }

  const grouped = groupScopesByResource(scopes);

  return (
    <Group gap="xs">
      {Object.entries(grouped).map(([resource, actions]) => (
        <Tooltip
          key={resource}
          label={actions.map((a) => `${resource}:${a}`).join(", ")}
          withArrow
        >
          <Badge
            size="sm"
            variant="light"
            color={ACTION_COLOR[actions.includes("write") ? "write" : actions[0]] ?? "gray"}
            style={{ cursor: "default", textTransform: "none" }}
          >
            {resource} · {actions.join("/")}
          </Badge>
        </Tooltip>
      ))}
    </Group>
  );
}
