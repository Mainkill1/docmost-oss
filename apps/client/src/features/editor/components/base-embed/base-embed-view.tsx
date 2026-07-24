import { NodeViewWrapper, NodeViewProps } from "@tiptap/react";
import { Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { BasePageShell } from "@/features/base/components/base-page";

/**
 * Inline base embed. The node's `pageId` attr points at the base page created by
 * `insertBaseEmbedBlock`; render the base grid/kanban shell in compact embedded
 * mode. Until the id is assigned (right after insertion) show a brief pending
 * state. The export name is preserved so the editor extension's
 * ReactNodeViewRenderer registration still resolves.
 */
export function BaseEmbedView(props: NodeViewProps) {
  const { t } = useTranslation();
  const pageId = props.node.attrs.pageId as string | null;

  return (
    <NodeViewWrapper>
      {pageId ? (
        <BasePageShell pageId={pageId} embedded />
      ) : (
        <Text size="sm" c="dimmed" p="sm">
          {t("Preparing base…")}
        </Text>
      )}
    </NodeViewWrapper>
  );
}
