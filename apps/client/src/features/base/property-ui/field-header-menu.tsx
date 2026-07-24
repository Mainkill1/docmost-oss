import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { ActionIcon, Menu } from "@mantine/core";
import { modals } from "@mantine/modals";
import { useDisclosure } from "@mantine/hooks";
import {
  IconArrowLeft,
  IconArrowRight,
  IconDotsVertical,
  IconEyeOff,
  IconPencil,
  IconTrash,
  IconTypography,
} from "@tabler/icons-react";
import { generateJitteredKeyBetween } from "fractional-indexing-jittered";
import {
  useCreatePropertyMutation,
  useDeletePropertyMutation,
  useReorderPropertyMutation,
  useUpdateViewMutation,
} from "@/features/base/queries/use-base-mutations";
import { getFieldDescriptor } from "@/features/base/registry/field-registry";
import { orderedPropertyIds } from "@/features/base/views/table/columns";
import type {
  IBase,
  IBaseProperty,
  IBaseView,
} from "@/features/base/types/base.types";
import { FieldConfigModal } from "./field-config-modal";
import { FieldTypeChangeModal } from "./field-type-change";

/** fractional-index between two positions; never throws on a non-monotonic pair. */
function safeKeyBetween(a: string | null, b: string | null): string {
  try {
    return generateJitteredKeyBetween(a, b);
  } catch {
    return generateJitteredKeyBetween(a, null);
  }
}

/**
 * Bases — column-header "…" menu (Work Unit — property UI).
 *
 * Edit field, Change type, Insert left/right (create + reorder adjacent), Hide
 * (view config), and Delete (confirmed). All mutating items are gated on
 * `base.permissions.canEdit`; the **primary** property can never be hidden or
 * deleted. The config and type-change modals are owned here.
 */
export function FieldHeaderMenu({
  base,
  view,
  property,
}: {
  base: IBase;
  view: IBaseView;
  property: IBaseProperty;
}) {
  const { t } = useTranslation();
  const canEdit = base.permissions?.canEdit ?? false;

  const [configOpened, configHandlers] = useDisclosure(false);
  const [typeOpened, typeHandlers] = useDisclosure(false);

  const createProperty = useCreatePropertyMutation(base.pageId);
  const reorderProperty = useReorderPropertyMutation(base.pageId);
  const deleteProperty = useDeletePropertyMutation(base.pageId);
  const updateView = useUpdateViewMutation(base.pageId);

  const propById = useMemo(
    () => new Map(base.properties.map((p) => [p.id, p])),
    [base.properties],
  );

  // Create a new field immediately left/right of this column, then place it
  // there (fractional position for storage + explicit view propertyOrder).
  const insertAdjacent = async (side: "left" | "right") => {
    const order = orderedPropertyIds(base, view);
    const idx = order.indexOf(property.id);
    if (idx < 0) return;

    const leftId = side === "left" ? order[idx - 1] : property.id;
    const rightId = side === "left" ? property.id : order[idx + 1];
    const leftPos = leftId ? propById.get(leftId)?.position ?? null : null;
    const rightPos = rightId ? propById.get(rightId)?.position ?? null : null;
    const position = safeKeyBetween(leftPos, rightPos);

    const created = await createProperty.mutateAsync({
      name: t("New field"),
      type: "text",
      typeOptions: getFieldDescriptor("text").defaultTypeOptions?.() ?? {},
    });
    reorderProperty.mutate({ propertyId: created.id, position });

    const insertAt = side === "left" ? idx : idx + 1;
    const nextOrder = order.filter((id) => id !== created.id);
    nextOrder.splice(insertAt, 0, created.id);
    updateView.mutate({ viewId: view.id, config: { propertyOrder: nextOrder } });
  };

  const hideColumn = () => {
    const order = orderedPropertyIds(base, view);
    const hidden = new Set(view.config.hiddenPropertyIds ?? []);
    hidden.add(property.id);
    updateView.mutate({
      viewId: view.id,
      config: {
        hiddenPropertyIds: order.filter((id) => hidden.has(id)),
        visiblePropertyIds: order.filter((id) => !hidden.has(id)),
      },
    });
  };

  const confirmDelete = () => {
    modals.openConfirmModal({
      title: t("Delete field"),
      centered: true,
      children: t('Delete "{{name}}" and all of its values? This cannot be undone.', {
        name: property.name,
      }),
      labels: { confirm: t("Delete"), cancel: t("Cancel") },
      confirmProps: { color: "red" },
      onConfirm: () => deleteProperty.mutate({ propertyId: property.id }),
    });
  };

  // Every item is a mutating action — hide the menu entirely for viewers.
  if (!canEdit) return null;

  return (
    <>
      {/* stopPropagation on pointerdown so opening the menu never starts a
          column drag (the header itself is the drag source). */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        style={{ display: "flex" }}
      >
        <Menu position="bottom-end" withinPortal shadow="md" width={200}>
          <Menu.Target>
            <ActionIcon
              size="sm"
              variant="subtle"
              color="gray"
              aria-label={t("Field options")}
            >
              <IconDotsVertical size={14} />
            </ActionIcon>
          </Menu.Target>
          <Menu.Dropdown>
            <Menu.Item
              leftSection={<IconPencil size={14} />}
              disabled={!canEdit}
              onClick={configHandlers.open}
            >
              {t("Edit field")}
            </Menu.Item>
            <Menu.Item
              leftSection={<IconTypography size={14} />}
              disabled={!canEdit}
              onClick={typeHandlers.open}
            >
              {t("Change type")}
            </Menu.Item>
            <Menu.Divider />
            <Menu.Item
              leftSection={<IconArrowLeft size={14} />}
              disabled={!canEdit}
              onClick={() => insertAdjacent("left")}
            >
              {t("Insert left")}
            </Menu.Item>
            <Menu.Item
              leftSection={<IconArrowRight size={14} />}
              disabled={!canEdit}
              onClick={() => insertAdjacent("right")}
            >
              {t("Insert right")}
            </Menu.Item>
            <Menu.Divider />
            <Menu.Item
              leftSection={<IconEyeOff size={14} />}
              // The primary (title) column stays visible.
              disabled={!canEdit || property.isPrimary}
              onClick={hideColumn}
            >
              {t("Hide field")}
            </Menu.Item>
            <Menu.Item
              color="red"
              leftSection={<IconTrash size={14} />}
              // The primary property cannot be deleted.
              disabled={!canEdit || property.isPrimary}
              onClick={confirmDelete}
            >
              {t("Delete field")}
            </Menu.Item>
          </Menu.Dropdown>
        </Menu>
      </div>

      <FieldConfigModal
        base={base}
        property={property}
        opened={configOpened}
        onClose={configHandlers.close}
      />
      <FieldTypeChangeModal
        base={base}
        property={property}
        opened={typeOpened}
        onClose={typeHandlers.close}
      />
    </>
  );
}
