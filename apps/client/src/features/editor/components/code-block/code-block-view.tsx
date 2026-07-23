import { NodeViewContent, NodeViewProps, NodeViewWrapper } from "@tiptap/react";
import { ActionIcon, Group, Select, Text, Tooltip } from "@mantine/core";
import { CopyButton } from "@/components/common/copy-button";
import { useEffect, useState } from "react";
import { IconCheck, IconCopy, IconMinus, IconPlus } from "@tabler/icons-react";
import classes from "./code-block.module.css";
import React from "react";
import { Suspense } from "react";
import { useTranslation } from "react-i18next";

const MermaidView = React.lazy(
  () => import("@/features/editor/components/code-block/mermaid-view.tsx"),
);

function getLineCount(value: string) {
  if (!value) return 0;
  return value.split(/\r\n|\r|\n/).length;
}

function formatCodeSize(value: string) {
  const bytes = new TextEncoder().encode(value).length;
  if (bytes < 1024) return `${bytes} B`;

  const kilobytes = bytes / 1024;
  if (kilobytes < 1024) return `${kilobytes.toFixed(1)} KB`;

  return `${(kilobytes / 1024).toFixed(1)} MB`;
}

export default function CodeBlockView(props: NodeViewProps) {
  const { t } = useTranslation();
  const { node, updateAttributes, extension, editor, getPos } = props;
  const { collapsed: persistedCollapsed, language } = node.attrs;
  const [languageValue, setLanguageValue] = useState<string | null>(
    language || null,
  );
  const [isSelected, setIsSelected] = useState(false);
  const [localCollapsed, setLocalCollapsed] = useState(
    Boolean(persistedCollapsed),
  );
  const collapsed = localCollapsed;
  const lineCount = getLineCount(node.textContent);
  const languageLabel = language || t("auto");

  useEffect(() => {
    const updateSelection = () => {
      const { state } = editor;
      const { from, to } = state.selection;
      // Check if the selection intersects with the node's range
      const isNodeSelected =
        (from >= getPos() && from < getPos() + node.nodeSize) ||
        (to > getPos() && to <= getPos() + node.nodeSize);
      setIsSelected(isNodeSelected);
    };

    editor.on("selectionUpdate", updateSelection);
    return () => {
      editor.off("selectionUpdate", updateSelection);
    };
  }, [editor, getPos(), node.nodeSize]);

  useEffect(() => {
    setLocalCollapsed(Boolean(persistedCollapsed));
  }, [persistedCollapsed]);

  function changeLanguage(language: string) {
    setLanguageValue(language);
    updateAttributes({
      language: language,
    });
  }

  function toggleCollapsed() {
    const nextCollapsed = !collapsed;
    setLocalCollapsed(nextCollapsed);

    if (editor.isEditable) {
      updateAttributes({
        collapsed: nextCollapsed,
      });
    }
  }

  return (
    <NodeViewWrapper className="codeBlock">
      <Group
        justify="flex-end"
        contentEditable={false}
        className={classes.menuGroup}
      >
        <Tooltip
          label={collapsed ? t("Expand") : t("Collapse")}
          withArrow
          position="right"
        >
          <ActionIcon
            color="gray"
            variant="subtle"
            onClick={toggleCollapsed}
            aria-label={collapsed ? t("Expand") : t("Collapse")}
          >
            {collapsed ? <IconPlus size={16} /> : <IconMinus size={16} />}
          </ActionIcon>
        </Tooltip>

        <Select
          placeholder="auto"
          checkIconPosition="right"
          data={extension.options.lowlight.listLanguages().sort()}
          value={languageValue}
          onChange={changeLanguage}
          searchable
          style={{ maxWidth: "130px" }}
          classNames={{ input: classes.selectInput }}
          disabled={!editor.isEditable}
        />

        <CopyButton value={node?.textContent} timeout={2000}>
          {({ copied, copy }) => (
            <Tooltip
              label={copied ? t("Copied") : t("Copy")}
              withArrow
              position="right"
            >
              <ActionIcon
                color={copied ? "teal" : "gray"}
                variant="subtle"
                onClick={copy}
              >
                {copied ? <IconCheck size={16} /> : <IconCopy size={16} />}
              </ActionIcon>
            </Tooltip>
          )}
        </CopyButton>
      </Group>

      {collapsed && (
        <Group
          gap="xs"
          contentEditable={false}
          className={classes.collapsedSummary}
        >
          <Text size="sm" fw={600}>
            {languageLabel}
          </Text>
          <Text size="sm" c="dimmed">
            {t("{{count}} lines", { count: lineCount })}
          </Text>
          <Text size="sm" c="dimmed">
            {formatCodeSize(node.textContent)}
          </Text>
        </Group>
      )}

      <pre
        spellCheck="false"
        hidden={
          collapsed ||
          ((language === "mermaid" && !editor.isEditable) ||
            (language === "mermaid" && !isSelected)) &&
          node.textContent.length > 0
        }
      >
        {/* @ts-ignore */}
        <NodeViewContent as="code" className={`language-${language}`} />
      </pre>

      {language === "mermaid" && !collapsed && (
        <Suspense fallback={null}>
          <MermaidView props={props} />
        </Suspense>
      )}
    </NodeViewWrapper>
  );
}
