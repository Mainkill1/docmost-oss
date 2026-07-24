import { useEffect, useMemo, useState } from "react";
import { Button, Group, Modal } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { getFieldDescriptor } from "@/features/base/registry/field-registry";
import type {
  BaseCellValue,
  IBase,
  IBaseRow,
} from "@/features/base/types/base.types";
import { resolveCellValue, isEditableProperty, useVisibleColumns } from "./columns";
import type { IBaseView } from "@/features/base/types/base.types";
import styles from "./table-view.module.css";

export interface RowDetailModalProps {
  base: IBase;
  view: IBaseView;
  row: IBaseRow | null;
  canEdit: boolean;
  onClose: () => void;
  /** commit a cell patch (only changed, editable properties). */
  onSave: (rowId: string, patch: Record<string, BaseCellValue>) => void;
}

/**
 * Row-detail modal: expands a row into a vertical form of the field
 * descriptors' `RowDetailField` editors. Every property is shown (system/
 * computed ones read-only). Staged edits are collected locally and committed as
 * a single minimal cell patch on save.
 */
export function RowDetailModal({
  base,
  view,
  row,
  canEdit,
  onClose,
  onSave,
}: RowDetailModalProps) {
  const { t } = useTranslation();
  const columns = useVisibleColumns(base, view);

  // Show the view's columns first, then any remaining (hidden) properties, so
  // the detail form is a complete record editor.
  const properties = useMemo(() => {
    const shown = new Set(columns.map((c) => c.id));
    const rest = base.properties.filter((p) => !shown.has(p.id));
    return [...columns, ...rest];
  }, [columns, base.properties]);

  const [staged, setStaged] = useState<Record<string, BaseCellValue>>({});

  useEffect(() => {
    setStaged({});
  }, [row?.id]);

  if (!row) return null;

  const valueFor = (propId: string, fallback: BaseCellValue): BaseCellValue =>
    propId in staged ? staged[propId] : fallback;

  const handleSave = () => {
    const patch: Record<string, BaseCellValue> = {};
    for (const property of properties) {
      if (!isEditableProperty(property)) continue;
      if (!(property.id in staged)) continue;
      const original = resolveCellValue(property, row);
      if (staged[property.id] !== original) {
        patch[property.id] = staged[property.id];
      }
    }
    if (Object.keys(patch).length > 0) onSave(row.id, patch);
    onClose();
  };

  return (
    <Modal
      opened={row !== null}
      onClose={onClose}
      title={t("Row details")}
      size="lg"
    >
      {properties.map((property) => {
        const descriptor = getFieldDescriptor(property.type);
        const Icon = descriptor.icon;
        const { RowDetailField } = descriptor;
        const readOnly = !canEdit || !isEditableProperty(property);
        const original = resolveCellValue(property, row);
        return (
          <div key={property.id} className={styles.detailField}>
            <div className={styles.detailLabel}>
              <Icon size={14} />
              {property.name}
            </div>
            <RowDetailField
              value={valueFor(property.id, original)}
              property={property}
              row={row}
              readOnly={readOnly}
              onChange={(v) =>
                setStaged((s) => ({ ...s, [property.id]: v }))
              }
            />
          </div>
        );
      })}

      <Group justify="flex-end" mt="md">
        <Button variant="default" onClick={onClose}>
          {t("Close")}
        </Button>
        {canEdit && <Button onClick={handleSave}>{t("Save")}</Button>}
      </Group>
    </Modal>
  );
}
