import {
  BaseProperty,
  BaseRow,
  BaseView,
} from '@docmost/db/types/entity.types';
import {
  BasePropertyType,
  BaseViewType,
  IBaseProperty,
  IBaseRow,
  IBaseTypeOptions,
  IBaseView,
  IBaseViewConfig,
} from './base.types';

function iso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

export function propertyToDto(row: BaseProperty): IBaseProperty {
  return {
    id: row.id,
    pageId: row.pageId,
    name: row.name,
    type: row.type as BasePropertyType,
    position: row.position,
    typeOptions: (row.typeOptions as IBaseTypeOptions | null) ?? null,
    isPrimary: row.isPrimary,
    schemaVersion: row.schemaVersion,
    pendingType: (row.pendingType as BasePropertyType | null) ?? null,
    pendingTypeOptions:
      (row.pendingTypeOptions as IBaseTypeOptions | null) ?? null,
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  };
}

export function rowToDto(row: BaseRow): IBaseRow {
  return {
    id: row.id,
    pageId: row.pageId,
    cells: (row.cells as Record<string, any>) ?? {},
    position: row.position,
    creatorId: row.creatorId ?? null,
    lastUpdatedById: row.lastUpdatedById ?? null,
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  };
}

export function viewToDto(row: BaseView): IBaseView {
  return {
    id: row.id,
    pageId: row.pageId,
    name: row.name,
    type: row.type as BaseViewType,
    position: row.position,
    config: (row.config as IBaseViewConfig) ?? {},
    creatorId: row.creatorId ?? null,
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  };
}

// ---------------------------------------------------------------------------
// Keyset cursor codec — opaque base64url of a small JSON envelope.
// ---------------------------------------------------------------------------

export interface RowCursor {
  /** ordered sort-key values (strings or null), aligned with the sort spec. */
  v: (string | null)[];
  /** the row id tiebreaker (uuid v7). */
  id: string;
}

export function encodeCursor(cursor: RowCursor): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}

export function decodeCursor(raw: string): RowCursor | null {
  try {
    const parsed = JSON.parse(
      Buffer.from(raw, 'base64url').toString('utf8'),
    ) as RowCursor;
    if (!parsed || !Array.isArray(parsed.v) || typeof parsed.id !== 'string') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export interface BaseListCursor {
  position: string;
  id: string;
}

export function encodeBaseCursor(cursor: BaseListCursor): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}

export function decodeBaseCursor(raw: string): BaseListCursor | null {
  try {
    const parsed = JSON.parse(
      Buffer.from(raw, 'base64url').toString('utf8'),
    ) as BaseListCursor;
    if (
      !parsed ||
      typeof parsed.position !== 'string' ||
      typeof parsed.id !== 'string'
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------

export function csvCell(value: unknown): string {
  let s: string;
  if (value === null || value === undefined) {
    s = '';
  } else if (Array.isArray(value)) {
    s = value.map((v) => (v == null ? '' : String(v))).join(', ');
  } else if (typeof value === 'object') {
    s = JSON.stringify(value);
  } else {
    s = String(value);
  }
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}
