import { KeyboardEvent, MouseEvent } from "react";
import {
  ActionIcon,
  Badge,
  Button,
  Card,
  Group,
  Menu,
  Stack,
  Text,
  Tooltip,
} from "@mantine/core";
import {
  IconClockExclamation,
  IconDots,
  IconFileText,
  IconPencil,
  IconTrash,
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { ITemplate, TemplateTier } from "@/features/template/types/template.types.ts";
import { TemplateScopeBadge } from "@/features/template/components/template-scope-badge.tsx";
import { templateTitle } from "@/features/template/utils/template.utils.ts";

export interface TemplateCardProps {
  template: ITemplate;
  tier: TemplateTier;
  spaceName?: string;
  /** Whether this template looks abandoned (GC hint). */
  stale?: boolean;
  /** Whether the viewer may edit/delete (drives the overflow menu). */
  canManage?: boolean;
  onPreview: (template: ITemplate) => void;
  onUse: (template: ITemplate) => void;
  onEdit?: (template: ITemplate) => void;
  onDelete?: (template: ITemplate) => void;
}

/**
 * One gallery cell (§2.1). The whole card is the primary target (click /
 * Enter / Space open the preview); the "Use" button and overflow menu stop
 * propagation so they don't also trigger preview. A "Stale" badge is our
 * garbage-collection affordance — absent from every leader we studied.
 */
export function TemplateCard({
  template,
  tier,
  spaceName,
  stale,
  canManage,
  onPreview,
  onUse,
  onEdit,
  onDelete,
}: TemplateCardProps) {
  const { t } = useTranslation();
  const title = templateTitle(template.title, t);

  const openPreview = () => onPreview(template);
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openPreview();
    }
  };
  const stop = (e: MouseEvent) => e.stopPropagation();

  return (
    <Card
      withBorder
      radius="md"
      padding="md"
      role="button"
      tabIndex={0}
      onClick={openPreview}
      onKeyDown={onKeyDown}
      style={{ cursor: "pointer" }}
      aria-label={t("Preview template: {{title}}", { title })}
    >
      <Stack gap="sm" h="100%">
        <Group gap="sm" wrap="nowrap" align="flex-start">
          <Text size="xl" component="span" lh={1} aria-hidden>
            {template.icon || <IconFileText size={24} stroke={1.5} />}
          </Text>
          <Text fw={600} lineClamp={2} style={{ flex: 1 }}>
            {title}
          </Text>

          {canManage && (
            <Menu position="bottom-end" withinPortal shadow="md">
              <Menu.Target>
                <ActionIcon
                  variant="subtle"
                  color="gray"
                  onClick={stop}
                  aria-label={t("Template actions")}
                >
                  <IconDots size={18} />
                </ActionIcon>
              </Menu.Target>
              <Menu.Dropdown onClick={stop}>
                <Menu.Item
                  leftSection={<IconPencil size={16} />}
                  onClick={() => onEdit?.(template)}
                >
                  {t("Edit")}
                </Menu.Item>
                <Menu.Item
                  color="red"
                  leftSection={<IconTrash size={16} />}
                  onClick={() => onDelete?.(template)}
                >
                  {t("Delete")}
                </Menu.Item>
              </Menu.Dropdown>
            </Menu>
          )}
        </Group>

        {template.description && (
          <Text size="sm" c="dimmed" lineClamp={2}>
            {template.description}
          </Text>
        )}

        <Group justify="space-between" mt="auto" wrap="nowrap">
          <Group gap={6} wrap="nowrap">
            <TemplateScopeBadge tier={tier} spaceName={spaceName} />
            {stale && (
              <Tooltip
                label={t("Not updated in a while — consider retiring it")}
                withArrow
              >
                <Badge
                  variant="light"
                  color="orange"
                  radius="sm"
                  size="sm"
                  leftSection={<IconClockExclamation size={12} />}
                >
                  {t("Stale")}
                </Badge>
              </Tooltip>
            )}
          </Group>
          <Button
            size="xs"
            variant="light"
            onClick={(e) => {
              stop(e);
              onUse(template);
            }}
          >
            {t("Use")}
          </Button>
        </Group>
      </Stack>
    </Card>
  );
}
