import { useState } from "react";
import { Anchor, Group, Skeleton, Table, Text } from "@mantine/core";
import { IconChevronDown, IconChevronRight } from "@tabler/icons-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { CustomAvatar } from "@/components/ui/custom-avatar.tsx";
import { AutoTooltipText } from "@/components/ui/auto-tooltip-text.tsx";
import { formattedDate } from "@/lib/time.ts";
import { IAuditLog } from "@/features/audit/types.ts";
import { getEventLabel } from "@/features/audit/data/audit-events.ts";
import {
  getAuditResourceLink,
  isAuditEntryExpandable,
} from "@/features/audit/utils/audit-entry.ts";
import { AuditDetailPanel } from "@/features/audit/components/audit-detail-panel.tsx";

const CHEVRON_SLOT_WIDTH = 16;

function ActorCell({ entry }: { entry: IAuditLog }) {
  const { t } = useTranslation();

  if (!entry.actor) {
    return (
      <Text fz="sm" fs="italic" c="dimmed">
        {t("System process")}
      </Text>
    );
  }

  return (
    <Group gap="xs" wrap="nowrap" style={{ minWidth: 0 }}>
      <CustomAvatar
        size="sm"
        avatarUrl={entry.actor.avatarUrl}
        name={entry.actor.name}
      />
      <div style={{ minWidth: 0, overflow: "hidden" }}>
        <AutoTooltipText fz="sm" fw={500} lineClamp={1}>
          {entry.actor.name}
        </AutoTooltipText>
        <Text fz="xs" c="dimmed" lineClamp={1}>
          {entry.actor.email}
        </Text>
      </div>
    </Group>
  );
}

function ResourceCell({
  entry,
  link,
}: {
  entry: IAuditLog;
  link: string | null;
}) {
  if (!entry.resource) {
    return (
      <Text fz="sm" c="dimmed">
        —
      </Text>
    );
  }

  if (link) {
    return (
      <Anchor
        component={Link}
        to={link}
        size="sm"
        underline="never"
        style={{ color: "var(--mantine-color-text)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <AutoTooltipText fz="sm" lineClamp={1}>
          {entry.resource.name}
        </AutoTooltipText>
      </Anchor>
    );
  }

  return (
    <AutoTooltipText fz="sm" lineClamp={1}>
      {entry.resource.name}
    </AutoTooltipText>
  );
}

export function AuditLogRow({ entry }: { entry: IAuditLog }) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);

  const expandable = isAuditEntryExpandable(entry);
  const link = getAuditResourceLink(entry);

  return (
    <>
      <Table.Tr
        onClick={expandable ? () => setExpanded((e) => !e) : undefined}
        style={{ cursor: expandable ? "pointer" : "default" }}
      >
        <Table.Td>
          <Group gap="sm" wrap="nowrap" style={{ minWidth: 0 }}>
            {expandable ? (
              expanded ? (
                <IconChevronDown size={CHEVRON_SLOT_WIDTH} />
              ) : (
                <IconChevronRight size={CHEVRON_SLOT_WIDTH} />
              )
            ) : (
              <div style={{ width: CHEVRON_SLOT_WIDTH, flexShrink: 0 }} />
            )}
            <ActorCell entry={entry} />
          </Group>
        </Table.Td>

        <Table.Td>
          <Text fz="sm">{t(getEventLabel(entry.event))}</Text>
        </Table.Td>

        <Table.Td>
          <ResourceCell entry={entry} link={link} />
        </Table.Td>

        <Table.Td>
          <Text fz="sm" style={{ whiteSpace: "nowrap" }}>
            {formattedDate(new Date(entry.createdAt))}
          </Text>
        </Table.Td>
      </Table.Tr>

      {expandable && expanded && (
        <Table.Tr>
          <Table.Td colSpan={4} bg="var(--mantine-color-default-hover)">
            <AuditDetailPanel entry={entry} />
          </Table.Td>
        </Table.Tr>
      )}
    </>
  );
}

/** Placeholder row shown while the list query is loading (spec §2.7). */
export function AuditSkeletonRow() {
  return (
    <Table.Tr>
      <Table.Td>
        <Group gap="sm" wrap="nowrap">
          <div style={{ width: CHEVRON_SLOT_WIDTH, flexShrink: 0 }} />
          <Skeleton height={32} circle />
          <div style={{ minWidth: 0 }}>
            <Skeleton height={10} width={120} radius="xl" />
            <Skeleton height={8} width={160} radius="xl" mt={6} />
          </div>
        </Group>
      </Table.Td>
      <Table.Td>
        <Skeleton height={10} width={100} radius="xl" />
      </Table.Td>
      <Table.Td>
        <Skeleton height={10} width={120} radius="xl" />
      </Table.Td>
      <Table.Td>
        <Skeleton height={10} width={110} radius="xl" />
      </Table.Td>
    </Table.Tr>
  );
}
