import { useCallback, useEffect, useState } from "react";
import { Editor } from "@tiptap/react";
import {
  Button,
  Group,
  Loader,
  Modal,
  ScrollArea,
  Stack,
  Text,
  TextInput,
  UnstyledButton,
} from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { IconTicket } from "@tabler/icons-react";
import { Range } from "@tiptap/core";
import { useTranslation } from "react-i18next";
import {
  usePlaneResolveQuery,
  usePlaneSearchQuery,
} from "@/features/plane/queries/plane-query";
import { IPlaneReference } from "@/features/plane/types/plane.types";

type DialogRequest = {
  range?: Range;
};

export function PlaneReferenceDialog({ editor }: { editor: Editor }) {
  const { t } = useTranslation();
  const [opened, { open, close }] = useDisclosure(false);
  const [query, setQuery] = useState("");
  const [request, setRequest] = useState<DialogRequest | null>(null);
  const isUrl = /^https?:\/\//i.test(query.trim());
  const resolveQuery = usePlaneResolveQuery(query.trim(), opened && isUrl);
  const searchQuery = usePlaneSearchQuery(query.trim(), opened && !isUrl);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<DialogRequest>).detail ?? {};
      setRequest(detail);
      setQuery("");
      open();
    };
    document.addEventListener("openPlaneReferenceDialog", handler);
    return () =>
      document.removeEventListener("openPlaneReferenceDialog", handler);
  }, [open]);

  const insertReference = useCallback(
    (reference: IPlaneReference) => {
      let chain = editor.chain().focus();
      if (request?.range) {
        chain = chain.deleteRange(request.range);
      }
      chain.insertPlaneReference(reference as any).run();
      close();
    },
    [close, editor, request],
  );

  const handleSubmit = useCallback(
    (event) => {
      event.preventDefault();
      if (resolveQuery.data) {
        insertReference(resolveQuery.data);
      }
    },
    [insertReference, resolveQuery.data],
  );

  const results = isUrl
    ? resolveQuery.data
      ? [resolveQuery.data]
      : []
    : searchQuery.data ?? [];
  const loading = isUrl ? resolveQuery.isFetching : searchQuery.isFetching;

  return (
    <Modal opened={opened} onClose={close} title={t("Plane reference")} size={520}>
      <form onSubmit={handleSubmit}>
        <Stack gap="sm">
          <TextInput
            leftSection={<IconTicket size={16} />}
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
            placeholder={t("Paste Plane URL or enter ticket ID")}
            data-autofocus
          />

          {loading && (
            <Group gap="xs">
              <Loader size="xs" />
              <Text size="sm" c="dimmed">
                {t("Searching")}
              </Text>
            </Group>
          )}

          {results.length > 0 && (
            <ScrollArea.Autosize mah={260} type="auto">
              <Stack gap={4}>
                {results.map((item) => (
                  <UnstyledButton
                    key={`${item.type}-${item.issueKey ?? item.entityId ?? item.url}`}
                    onClick={() => insertReference(item)}
                    p="xs"
                    style={{ borderRadius: 6 }}
                  >
                    <Group gap="sm" wrap="nowrap">
                      <IconTicket size={18} />
                      <div style={{ minWidth: 0 }}>
                        <Text size="sm" fw={600} truncate>
                          {item.title}
                        </Text>
                        <Text size="xs" c="dimmed" truncate>
                          {item.workspaceSlug ?? t("Plane")}
                          {item.issueKey ? ` / ${item.issueKey}` : ""}
                        </Text>
                      </div>
                    </Group>
                  </UnstyledButton>
                ))}
              </Stack>
            </ScrollArea.Autosize>
          )}

          <Group justify="flex-end">
            <Button variant="default" onClick={close}>
              {t("Cancel")}
            </Button>
            <Button type="submit" disabled={!resolveQuery.data}>
              {t("Insert")}
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}
