/**
 * Path navigator — renders the folder stack as clickable crumbs.
 * Purely presentational; navigation intent flows up via `onNavigate`.
 */

import { Anchor, Breadcrumbs, Text } from "@mantine/core";
import { IconChevronRight } from "@tabler/icons-react";
import type { FileManagerCrumb } from "../types/file-manager.types";

export function FileManagerBreadcrumbs({
  crumbs,
  onNavigate,
}: {
  crumbs: FileManagerCrumb[];
  onNavigate: (id: string | null) => void;
}) {
  return (
    <Breadcrumbs
      separator={<IconChevronRight size={14} color="var(--mantine-color-dimmed)" />}
      styles={{ separator: { marginInline: 4 } }}
    >
      {crumbs.map((crumb, i) => {
        const isLast = i === crumbs.length - 1;
        if (isLast) {
          return (
            <Text key={crumb.id ?? "root"} size="sm" fw={600}>
              {crumb.name}
            </Text>
          );
        }
        return (
          <Anchor
            key={crumb.id ?? "root"}
            size="sm"
            c="dimmed"
            onClick={() => onNavigate(crumb.id)}
          >
            {crumb.name}
          </Anchor>
        );
      })}
    </Breadcrumbs>
  );
}
