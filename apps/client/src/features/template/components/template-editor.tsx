import { KeyboardEvent, ReactNode, useEffect, useRef, useState } from "react";
import {
  ActionIcon,
  Anchor,
  Button,
  Group,
  Loader,
  Popover,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import {
  IconCheck,
  IconChevronLeft,
  IconSettings,
} from "@tabler/icons-react";
import { notifications } from "@mantine/notifications";
import { useTranslation } from "react-i18next";
import EmojiPicker from "@/components/ui/emoji-picker.tsx";
import { CustomAvatar } from "@/components/ui/custom-avatar.tsx";
import { timeAgo } from "@/lib/time.ts";
import {
  useTemplateQuery,
  useUpdateTemplateMutation,
} from "@/features/template/queries/template-query.ts";
import { useTemplateAutosave } from "@/features/template/hooks/use-template-autosave.ts";
import { TemplateDocument } from "@/features/template/types/template.types.ts";
import { TemplateScopeSelect } from "@/features/template/components/template-scope-select.tsx";

interface TemplateEditorProps {
  templateId: string;
  /** Back link target (→ /templates). */
  onBack: () => void;
  /**
   * Integration seam: the shared rich page editor. Receives the current
   * content and an onChange that feeds autosave. Wired to the real editor
   * (slash menu, bubble menu, tables, …) at integration; a plain textarea-free
   * fallback keeps the shell usable in isolation.
   */
  renderBody?: (props: {
    content: TemplateDocument | null;
    onChange: (content: TemplateDocument) => void;
  }) => ReactNode;
}

/** Small save-status pill for the editor header (§2.4). */
function SaveStatus({
  status,
  onRetry,
}: {
  status: ReturnType<typeof useTemplateAutosave>["status"];
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  if (status === "saving")
    return (
      <Text size="xs" c="dimmed">
        {t("Saving…")}
      </Text>
    );
  if (status === "saved")
    return (
      <Group gap={4}>
        <IconCheck size={14} color="var(--mantine-color-green-6)" />
        <Text size="xs" c="dimmed">
          {t("Saved")}
        </Text>
      </Group>
    );
  if (status === "error")
    return (
      <Anchor size="xs" c="red" onClick={onRetry}>
        {t("Save failed. Retry")}
      </Anchor>
    );
  return null;
}

/**
 * Full-page template editor (§2.4). Owns title/icon/scope/content local state,
 * hydrating from the server without marking dirty, and routes edits through
 * the autosave hook. Scope changes are staged in the settings popover and
 * applied immediately on Save (with a "scope updated" notice when it moved).
 */
export function TemplateEditor({
  templateId,
  onBack,
  renderBody,
}: TemplateEditorProps) {
  const { t } = useTranslation();
  const { data: template, isLoading } = useTemplateQuery(templateId);
  const autosave = useTemplateAutosave(templateId);
  const scopeMutation = useUpdateTemplateMutation();

  const [title, setTitle] = useState("");
  const [icon, setIcon] = useState<string | null>(null);
  const [content, setContent] = useState<TemplateDocument | null>(null);
  const [spaceId, setSpaceId] = useState<string | null>(null);

  // Settings popover: staged scope draft.
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [draftSpaceId, setDraftSpaceId] = useState<string | null>(null);

  const hydratedRef = useRef(false);

  // Initial hydration only — must not mark the document dirty (§2.4).
  useEffect(() => {
    if (template && !hydratedRef.current) {
      hydratedRef.current = true;
      setTitle(template.title ?? "");
      setIcon(template.icon ?? null);
      setContent(template.content ?? null);
      setSpaceId(template.spaceId ?? null);
    }
  }, [template]);

  // Uses key-presence (`in`) rather than nullish-coalescing so an explicit
  // `icon: null` (remove) is honoured instead of falling back to the old icon.
  const stage = (next: {
    title?: string;
    icon?: string | null;
    content?: TemplateDocument | null;
  }) => {
    autosave.markDirty({
      title: "title" in next ? (next.title as string) : title,
      icon: "icon" in next ? (next.icon ?? null) : icon,
      content: "content" in next ? (next.content ?? null) : content,
    });
  };

  const onTitleChange = (value: string) => {
    setTitle(value);
    stage({ title: value });
  };
  const onIconSelect = (emoji: { native: string }) => {
    setIcon(emoji.native);
    stage({ icon: emoji.native });
  };
  const onIconRemove = () => {
    setIcon(null);
    stage({ icon: null });
  };
  const onContentChange = (next: TemplateDocument) => {
    setContent(next);
    stage({ content: next });
  };
  const onTitleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      // Move focus into the body region (§2.4).
      (
        document.querySelector<HTMLElement>("[data-template-body] [contenteditable], [data-template-body] textarea")
      )?.focus();
    }
  };

  const openSettings = () => {
    setDraftSpaceId(spaceId);
    setSettingsOpen(true);
  };
  const saveScope = () => {
    const changed = (draftSpaceId ?? null) !== (spaceId ?? null);
    setSettingsOpen(false);
    if (!changed) return;
    scopeMutation.mutate(
      { templateId, spaceId: draftSpaceId },
      {
        onSuccess: () => {
          setSpaceId(draftSpaceId ?? null);
          notifications.show({ message: t("Template scope updated") });
        },
      },
    );
  };

  if (isLoading || !template) {
    return (
      <Group justify="center" py="xl">
        <Loader />
      </Group>
    );
  }

  return (
    <Stack gap="md">
      <Group justify="space-between">
        <Anchor
          size="sm"
          onClick={onBack}
          style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
        >
          <IconChevronLeft size={16} />
          {t("Templates")}
        </Anchor>
        <Group gap="sm">
          <SaveStatus status={autosave.status} onRetry={autosave.saveNow} />
          <Popover
            opened={settingsOpen}
            onChange={setSettingsOpen}
            position="bottom-end"
            withinPortal
            trapFocus
            closeOnEscape
          >
            <Popover.Target>
              <ActionIcon
                variant="subtle"
                color="gray"
                onClick={() => (settingsOpen ? setSettingsOpen(false) : openSettings())}
                aria-label={t("Template settings")}
              >
                <IconSettings size={18} />
              </ActionIcon>
            </Popover.Target>
            <Popover.Dropdown>
              <Stack gap="sm" w={240}>
                <TemplateScopeSelect
                  value={draftSpaceId}
                  onChange={setDraftSpaceId}
                />
                <Group justify="flex-end" gap="xs">
                  <Button
                    size="xs"
                    variant="default"
                    onClick={() => setSettingsOpen(false)}
                  >
                    {t("Cancel")}
                  </Button>
                  <Button
                    size="xs"
                    onClick={saveScope}
                    loading={scopeMutation.isPending}
                  >
                    {t("Save")}
                  </Button>
                </Group>
              </Stack>
            </Popover.Dropdown>
          </Popover>
        </Group>
      </Group>

      <Group gap="sm" wrap="nowrap" align="center">
        <EmojiPicker
          onEmojiSelect={onIconSelect}
          removeEmojiAction={onIconRemove}
          readOnly={false}
          icon={
            <Text size="28px" lh={1}>
              {icon || "📄"}
            </Text>
          }
        />
        <TextInput
          variant="unstyled"
          size="xl"
          placeholder={t("Untitled")}
          data-autofocus
          value={title}
          onChange={(e) => onTitleChange(e.currentTarget.value)}
          onKeyDown={onTitleKeyDown}
          style={{ flex: 1 }}
          styles={{ input: { fontWeight: 700, fontSize: 28 } }}
        />
      </Group>

      <Group gap="xs">
        <CustomAvatar
          name={template.creator?.name ?? t("Unknown")}
          avatarUrl={template.creator?.avatarUrl ?? undefined}
          size={20}
        />
        <Text size="xs" c="dimmed">
          {t("By {{name}}", { name: template.creator?.name ?? t("Unknown") })}
          {" · "}
          {t("Updated {{when}}", {
            when: timeAgo(new Date(template.updatedAt)),
          })}
        </Text>
      </Group>

      <div data-template-body>
        {renderBody ? (
          renderBody({ content, onChange: onContentChange })
        ) : (
          <Text size="sm" c="dimmed">
            {t("The editor body wires in at integration.")}
          </Text>
        )}
      </div>
    </Stack>
  );
}
