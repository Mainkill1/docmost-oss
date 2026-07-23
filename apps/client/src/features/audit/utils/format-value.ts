/**
 * Value formatting shared by the change diff and metadata list (spec §2.8):
 *   null/undefined → "—"; boolean → "true"/"false"; object/array → JSON; else String().
 */
export function formatAuditValue(value: unknown): string {
  if (value === null || value === undefined) {
    return "—";
  }
  if (typeof value === "boolean") {
    return value ? "true" : "false";
  }
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
}
