import { Menu, UnstyledButton } from "@mantine/core";
import {
  IconLayoutKanban,
  IconTable,
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { useHasFeature, Feature } from "@/lib/features";
import { useCreateBaseInSpaceMutation } from "./use-base-peripheral";

interface NewBaseMenuProps {
  /** space the new base is created in. */
  spaceId: string;
  /** the sidebar trigger; falls back to a plain button when omitted. */
  children: React.ReactNode;
  /** fired after the create request resolves (e.g. close a mobile sidebar). */
  onCreated?: () => void;
}

/**
 * Bases — "New base" create surface (Work Unit J).
 *
 * Wraps a caller-supplied trigger (styled to match the sidebar) in a dropdown
 * that offers a blank base or the `kanban` starter template. Both paths hit
 * `/bases/create` (top-level, `spaceId`-scoped), then navigate to the new base
 * and refresh the space tree. Rendered only when the bases feature ships in
 * this build, matching how base creation is gated in the editor slash menu.
 */
export function NewBaseMenu({ spaceId, children, onCreated }: NewBaseMenuProps) {
  const { t } = useTranslation();
  const hasBases = useHasFeature(Feature.BASES);
  const createBase = useCreateBaseInSpaceMutation(spaceId);

  if (!hasBases) return null;

  const create = (template?: "kanban") =>
    createBase.mutate(template ? { template } : undefined, {
      onSuccess: () => onCreated?.(),
    });

  return (
    <Menu shadow="md" width={200} position="right-start" withArrow>
      <Menu.Target>{children}</Menu.Target>
      <Menu.Dropdown>
        <Menu.Label>{t("New base")}</Menu.Label>
        <Menu.Item
          leftSection={<IconTable size={16} />}
          onClick={() => create()}
        >
          {t("Blank base")}
        </Menu.Item>
        <Menu.Item
          leftSection={<IconLayoutKanban size={16} />}
          onClick={() => create("kanban")}
        >
          {t("Kanban board")}
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
}

interface NewBaseSidebarButtonProps {
  spaceId: string;
  className?: string;
  /** rendered inside the button (icon + label), styled by the caller. */
  children: React.ReactNode;
  onCreated?: () => void;
}

/**
 * Convenience trigger: a sidebar-styled button that opens {@link NewBaseMenu}.
 * Returns null (feature-gated) via the wrapping menu, so the sidebar row simply
 * disappears when bases aren't shipped.
 */
export function NewBaseSidebarButton({
  spaceId,
  className,
  children,
  onCreated,
}: NewBaseSidebarButtonProps) {
  return (
    <NewBaseMenu spaceId={spaceId} onCreated={onCreated}>
      <UnstyledButton className={className}>{children}</UnstyledButton>
    </NewBaseMenu>
  );
}
