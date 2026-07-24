import React, { type ComponentType } from "react";
import {
  SYSTEM_PROPERTY_TYPES,
  type BaseCellValue,
  type BasePropertyType,
  type FilterOperator,
  type IBaseProperty,
  type IBaseRow,
  type IBaseTypeOptions,
} from "@/features/base/types/base.types";

/**
 * ============================================================================
 * FROZEN INTERFACE — Field-type descriptor registry (Unit K)
 * ----------------------------------------------------------------------------
 * Unit F registers one `FieldDescriptor` per property type (per cluster). The
 * grid (D), kanban (E), row-detail, filter builder (G) and config UI all read
 * descriptors *only* through `getFieldDescriptor` / `getAllFieldDescriptors`.
 *
 * FREEZE POLICY: additive only. Adding an optional descriptor field or a new
 * component prop is safe; renaming/removing a field or changing a prop's
 * required-ness is a breaking change and must be coordinated with F + D/E/G.
 *
 * Unit F owns the real per-type components; this module ships ONLY the
 * interface, the registry, and a graceful plain-text fallback so views render
 * correctly for every type before F lands.
 * ============================================================================
 */

// ---------------------------------------------------------------------------
// Component prop contracts (what D/E/G pass into F's components)
// ---------------------------------------------------------------------------

/** Read-only cell display (grid cell, kanban card face). */
export interface CellRendererProps {
  value: BaseCellValue;
  property: IBaseProperty;
  row: IBaseRow;
  /** compact face rendering (kanban card / embedded). */
  dense?: boolean;
}

/** Inline cell editor (grid double-click / kanban quick edit). */
export interface CellEditorProps {
  value: BaseCellValue;
  property: IBaseProperty;
  row: IBaseRow;
  /** stage a new value (local); the host debounces/commits. */
  onChange: (value: BaseCellValue) => void;
  /** commit the staged value (Enter / blur). */
  onCommit?: () => void;
  /** abandon editing (Escape). */
  onCancel?: () => void;
  autoFocus?: boolean;
}

/** Per-field editor inside the row-detail modal (a labelled form control). */
export interface RowDetailFieldProps {
  value: BaseCellValue;
  property: IBaseProperty;
  row: IBaseRow;
  onChange: (value: BaseCellValue) => void;
  readOnly?: boolean;
}

/** Property config panel (edit `typeOptions` for this type). */
export interface FieldConfigUIProps {
  property?: IBaseProperty;
  typeOptions: IBaseTypeOptions;
  onChange: (typeOptions: IBaseTypeOptions) => void;
}

/** Which filter-input widget the filter builder (G) mounts for this type. */
export type FilterInputKind =
  | "choices"
  | "number"
  | "boolean"
  | "text"
  | "person"
  | "date";

export interface FieldDescriptor {
  type: BasePropertyType;
  /** tabler icon (or any React component) shown in pickers/headers. */
  icon: ComponentType<{ size?: number | string }>;
  /** i18n key / human label for the type in menus. */
  label: string;
  CellRenderer: ComponentType<CellRendererProps>;
  CellEditor: ComponentType<CellEditorProps>;
  RowDetailField: ComponentType<RowDetailFieldProps>;
  /** absent for types with no configurable options (file/page/system types). */
  ConfigUI?: ComponentType<FieldConfigUIProps>;
  /** factory for a new property's initial `type_options`. */
  defaultTypeOptions?: () => IBaseTypeOptions;
  filterInputKind: FilterInputKind;
  /** system = read-only/computed (formula, createdAt, lastEditedAt, lastEditedBy). */
  isSystem: boolean;
  /** system types derive their value from the row rather than `cells`. */
  systemAccessor?: (row: IBaseRow) => BaseCellValue;
  /** the operator subset this type advertises to the filter builder. */
  supportedOperators: FilterOperator[];
}

// ---------------------------------------------------------------------------
// Registry
// ---------------------------------------------------------------------------

const registry = new Map<BasePropertyType, FieldDescriptor>();

/** Unit F calls this (typically at module load) to register a type's descriptor. */
export function registerField(descriptor: FieldDescriptor): void {
  registry.set(descriptor.type, descriptor);
}

/**
 * Resolve a descriptor for `type`. Never throws / never returns undefined: if F
 * has not registered the type yet, a graceful plain-text fallback descriptor is
 * synthesised so grids/cards/row-detail still render.
 */
export function getFieldDescriptor(type: BasePropertyType): FieldDescriptor {
  return registry.get(type) ?? makeFallbackDescriptor(type);
}

/** All *registered* descriptors (fallbacks are not enumerated). */
export function getAllFieldDescriptors(): FieldDescriptor[] {
  return Array.from(registry.values());
}

/** Whether a real descriptor (not a fallback) exists for `type`. */
export function hasFieldDescriptor(type: BasePropertyType): boolean {
  return registry.has(type);
}

// ---------------------------------------------------------------------------
// Graceful fallback (plain-text) — used until Unit F registers a real descriptor
// ---------------------------------------------------------------------------

function cellToText(value: BaseCellValue): string {
  if (value == null) return "";
  if (Array.isArray(value)) return value.join(", ");
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

const FallbackCellRenderer: ComponentType<CellRendererProps> = (props) =>
  React.createElement(
    "span",
    { className: "base-cell-fallback", style: { color: "var(--mantine-color-dimmed)" } },
    cellToText(props.value),
  );

const FallbackCellEditor: ComponentType<CellEditorProps> = (props) =>
  React.createElement("input", {
    defaultValue: cellToText(props.value),
    autoFocus: props.autoFocus,
    style: { width: "100%", border: "none", background: "transparent", font: "inherit" },
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      props.onChange(e.currentTarget.value),
    onBlur: () => props.onCommit?.(),
    onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter") props.onCommit?.();
      if (e.key === "Escape") props.onCancel?.();
    },
  });

const FallbackRowDetailField: ComponentType<RowDetailFieldProps> = (props) =>
  React.createElement("input", {
    defaultValue: cellToText(props.value),
    readOnly: props.readOnly,
    style: { width: "100%" },
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      props.onChange(e.currentTarget.value),
  });

const FallbackIcon: ComponentType<{ size?: number | string }> = () => null;

/** Generic, safe operator set for the fallback (text-like + emptiness checks). */
const FALLBACK_OPERATORS: FilterOperator[] = [
  "eq",
  "neq",
  "contains",
  "ncontains",
  "isEmpty",
  "isNotEmpty",
];

function systemAccessorFor(
  type: BasePropertyType,
): ((row: IBaseRow) => BaseCellValue) | undefined {
  switch (type) {
    case "createdAt":
      return (row) => row.createdAt;
    case "lastEditedAt":
      return (row) => row.updatedAt;
    case "lastEditedBy":
      return (row) => row.lastUpdatedById ?? row.creatorId ?? null;
    default:
      return undefined;
  }
}

function makeFallbackDescriptor(type: BasePropertyType): FieldDescriptor {
  const isSystem = SYSTEM_PROPERTY_TYPES.has(type);
  return {
    type,
    icon: FallbackIcon,
    label: type,
    CellRenderer: FallbackCellRenderer,
    CellEditor: FallbackCellEditor,
    RowDetailField: FallbackRowDetailField,
    filterInputKind: "text",
    isSystem,
    systemAccessor: systemAccessorFor(type),
    supportedOperators: FALLBACK_OPERATORS,
  };
}
