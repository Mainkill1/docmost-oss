import { NodeViewProps, NodeViewWrapper } from "@tiptap/react";
import {
  ActionIcon,
  Badge,
  Group,
  Text,
  Tooltip,
  UnstyledButton,
} from "@mantine/core";
import {
  IconBriefcase,
  IconCalendarEvent,
  IconExternalLink,
  IconFileText,
  IconLayoutKanban,
  IconStack2,
  IconTicket,
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import classes from "./plane-reference-view.module.css";
import clsx from "clsx";
import { useEffect, useState } from "react";
import { resolvePlaneReference } from "@/features/plane/services/plane-service";

function getIcon(type: string) {
  if (type === "project") return IconBriefcase;
  if (type === "cycle") return IconCalendarEvent;
  if (type === "module") return IconStack2;
  if (type === "page") return IconFileText;
  if (type === "view") return IconLayoutKanban;
  return IconTicket;
}

function getLabel(
  type: string,
  workspaceSlug?: string,
  issueKey?: string,
  projectId?: string,
  entityId?: string,
) {
  if (type === "issue" && issueKey) return issueKey;
  const parts = [workspaceSlug, projectId, entityId].filter(Boolean);
  return parts.length > 0 ? parts.join(" / ") : type;
}

export default function PlaneReferenceView(props: NodeViewProps) {
  const { t } = useTranslation();
  const { editor, node, selected, updateAttributes } = props;
  const {
    url,
    type,
    title,
    workspaceSlug,
    projectId,
    issueKey,
    entityId,
    state,
    updatedAt,
  } = node.attrs;
  const [resolvedTitle, setResolvedTitle] = useState<string | null>(null);
  const missingDetails = !title || (!workspaceSlug && !issueKey);
  const Icon = getIcon(type);

  useEffect(() => {
    if (!url || !missingDetails) return;

    let cancelled = false;
    resolvePlaneReference(url)
      .then((reference) => {
        if (cancelled) return;
        setResolvedTitle(reference.title);
        if (editor.isEditable) {
          updateAttributes(reference);
        }
      })
      .catch(() => {
        if (!cancelled) setResolvedTitle(null);
      });

    return () => {
      cancelled = true;
    };
  }, [editor.isEditable, missingDetails, updateAttributes, url]);

  const open = () => {
    if (url) window.open(url, "_blank", "noopener,noreferrer");
  };

  const label = getLabel(type, workspaceSlug, issueKey, projectId, entityId);
  const displayTitle =
    title || resolvedTitle || url || t("Plane reference unavailable");

  return (
    <NodeViewWrapper>
      <div
        className={clsx(classes.reference, {
          [classes.referenceSelected]: selected,
        })}
        data-drag-handle
      >
        <Group justify="space-between" wrap="nowrap" gap="md">
          <Group wrap="nowrap" gap="sm" className={classes.title}>
            <Icon size={20} stroke={1.7} style={{ flexShrink: 0 }} />
            <div className={classes.title}>
              <UnstyledButton onClick={open} style={{ maxWidth: "100%" }}>
                <Text fw={600} size="sm" truncate>
                  {displayTitle}
                </Text>
              </UnstyledButton>
              <Text size="xs" truncate className={classes.meta}>
                {label}
                {updatedAt ? ` · ${new Date(updatedAt).toLocaleDateString()}` : ""}
              </Text>
            </div>
          </Group>

          <Group gap="xs" wrap="nowrap" style={{ flexShrink: 0 }}>
            {state && (
              <Badge size="sm" variant="light" color={state === "open" ? "green" : "gray"}>
                {state}
              </Badge>
            )}
            <Tooltip label={t("Open in Plane")} withArrow>
              <ActionIcon
                variant="subtle"
                color="dark"
                aria-label={t("Open in Plane")}
                onClick={open}
              >
                <IconExternalLink size={18} />
              </ActionIcon>
            </Tooltip>
          </Group>
        </Group>
      </div>
    </NodeViewWrapper>
  );
}
