import { ReactNode } from "react";
import {
  Button,
  Divider,
  Group,
  Loader,
  Modal,
  Stack,
  Text,
} from "@mantine/core";
import { IconFileText, IconPencil } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { timeAgo } from "@/lib/time.ts";
import { CustomAvatar } from "@/components/ui/custom-avatar.tsx";
import { ITemplate } from "@/features/template/types/template.types.ts";
import { useTemplateQuery } from "@/features/template/queries/template-query.ts";
import { templateTitle } from "@/features/template/utils/template.utils.ts";

interface TemplatePreviewModalProps {
  opened: boolean;
  templateId: string | null;
  onClose: () => void;
  onUse: (template: ITemplate) => void;
  onEdit?: (template: ITemplate) => void;
  canManage?: boolean;
  /**
   * Integration seam: renders the template's rich document read-only. Wired at
   * integration to the shared page editor in read mode so preview matches the
   * real page rendering (§2.2). When omitted, a plain fallback is shown.
   */
  renderContent?: (template: ITemplate) => ReactNode;
}

/**
 * Read-only preview of a template as it would appear as a page (§2.2). Fetches
 * the full record (with content) on open, showing a loader while it resolves.
 * The "Use template" and manager-only "Edit" actions delegate to the caller so
 * navigation and the destination flow stay owned by the gallery/picker.
 */
export function TemplatePreviewModal({
  opened,
  templateId,
  onClose,
  onUse,
  onEdit,
  canManage,
  renderContent,
}: TemplatePreviewModalProps) {
  const { t } = useTranslation();
  const { data: template, isLoading } = useTemplateQuery(
    opened ? (templateId ?? undefined) : undefined,
  );

  const title = template ? templateTitle(template.title, t) : t("Untitled");

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      size="xl"
      title={
        <Group gap="sm" wrap="nowrap">
          <Text size="xl" component="span" lh={1} aria-hidden>
            {template?.icon || <IconFileText size={22} stroke={1.5} />}
          </Text>
          <Text fw={600}>{title}</Text>
        </Group>
      }
    >
      {isLoading || !template ? (
        <Group justify="center" py="xl">
          <Loader />
        </Group>
      ) : (
        <Stack gap="md">
          <Group gap="xs">
            <CustomAvatar
              name={template.creator?.name ?? t("Unknown")}
              avatarUrl={template.creator?.avatarUrl ?? undefined}
              size={20}
            />
            <Text size="xs" c="dimmed">
              {t("By {{name}}", {
                name: template.creator?.name ?? t("Unknown"),
              })}
              {" · "}
              {t("Updated {{when}}", {
                when: timeAgo(new Date(template.updatedAt)),
              })}
            </Text>
          </Group>

          <Divider />

          <div>
            {renderContent ? (
              renderContent(template)
            ) : (
              <Text size="sm" c="dimmed">
                {template.description || t("This template has no content yet.")}
              </Text>
            )}
          </div>

          <Group justify="flex-end" mt="sm">
            {canManage && onEdit && (
              <Button
                variant="default"
                leftSection={<IconPencil size={16} />}
                onClick={() => onEdit(template)}
              >
                {t("Edit")}
              </Button>
            )}
            <Button onClick={() => onUse(template)}>{t("Use template")}</Button>
          </Group>
        </Stack>
      )}
    </Modal>
  );
}
