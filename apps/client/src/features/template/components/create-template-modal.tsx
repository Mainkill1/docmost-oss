import { FormEvent, useEffect, useState } from "react";
import { Button, Group, Modal, Stack, TextInput } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { ITemplate } from "@/features/template/types/template.types.ts";
import { useCreateTemplateMutation } from "@/features/template/queries/template-query.ts";
import { TemplateScopeSelect } from "@/features/template/components/template-scope-select.tsx";

interface CreateTemplateModalProps {
  opened: boolean;
  onClose: () => void;
  /** Pre-select a scope (e.g. opened from a space context). */
  defaultSpaceId?: string | null;
  /** Called with the created template so the caller can navigate to /templates/{id}. */
  onCreated?: (template: ITemplate) => void;
}

/**
 * Create Template modal (§2.3). Title is required (submit disabled while
 * blank); Enter submits. On success the caller decides navigation — this
 * component stays route-agnostic to keep the module self-contained.
 */
export function CreateTemplateModal({
  opened,
  onClose,
  defaultSpaceId,
  onCreated,
}: CreateTemplateModalProps) {
  const { t } = useTranslation();
  const createMutation = useCreateTemplateMutation();

  const [title, setTitle] = useState("");
  // undefined here means "not yet chosen"; resolved to a concrete value on open.
  const [spaceId, setSpaceId] = useState<string | null>(
    defaultSpaceId ?? null,
  );

  useEffect(() => {
    if (opened) {
      setTitle("");
      setSpaceId(defaultSpaceId ?? null);
    }
  }, [opened, defaultSpaceId]);

  const canSubmit = title.trim().length > 0 && !createMutation.isPending;

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (!canSubmit) return;
    createMutation.mutate(
      { title: title.trim(), spaceId },
      {
        onSuccess: (created) => {
          onClose();
          onCreated?.(created);
        },
      },
    );
  };

  return (
    <Modal opened={opened} onClose={onClose} title={t("New template")} centered>
      <form onSubmit={submit}>
        <Stack gap="md">
          <TextInput
            label={t("Title")}
            placeholder={t("Untitled")}
            data-autofocus
            value={title}
            onChange={(e) => setTitle(e.currentTarget.value)}
            required
          />
          <TemplateScopeSelect value={spaceId} onChange={setSpaceId} />
          <Group justify="flex-end" mt="sm">
            <Button variant="default" onClick={onClose}>
              {t("Cancel")}
            </Button>
            <Button
              type="submit"
              disabled={!canSubmit}
              loading={createMutation.isPending}
            >
              {t("Create")}
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}
