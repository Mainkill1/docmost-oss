import dayjs from "dayjs";
import type { BaseCellValue } from "@/features/base/types/base.types";

/**
 * Format an ISO-8601 UTC cell/system value for read-only display. System date
 * types (createdAt/lastEditedAt) always carry an ISO string; anything else
 * renders empty.
 */
export function formatDateCell(
  value: BaseCellValue,
  opts?: { includeTime?: boolean },
): string {
  if (typeof value !== "string" || !value) return "";
  const d = dayjs(value);
  if (!d.isValid()) return "";
  return d.format(opts?.includeTime === false ? "MMM D, YYYY" : "MMM D, YYYY h:mm A");
}
