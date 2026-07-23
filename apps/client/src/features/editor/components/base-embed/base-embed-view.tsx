import { NodeViewWrapper, NodeViewProps } from "@tiptap/react";
import LocalUnavailable from "@/pages/local-unavailable";

// Bases (the Notion-style database feature) are deferred to a future local
// release. This node view previously embedded the proprietary base grid; it now
// renders the standard "not implemented locally" marker so any existing base
// embed nodes in a document degrade gracefully. The export name is preserved so
// the editor extension registration (ReactNodeViewRenderer) still resolves.
export function BaseEmbedView(_props: NodeViewProps) {
  return (
    <NodeViewWrapper>
      <LocalUnavailable feature="Bases" />
    </NodeViewWrapper>
  );
}
