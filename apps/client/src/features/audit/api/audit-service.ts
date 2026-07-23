import api from "@/lib/api-client";
import { IPagination } from "@/lib/types.ts";
import {
  IAuditListParams,
  IAuditLog,
  IAuditRetention,
  IUpdateAuditRetention,
} from "@/features/audit/types.ts";

/**
 * Fixed page size the client requests (spec §2.11). The server caps limit at 100
 * and defaults to 20 when omitted, so we always send this explicitly.
 */
export const AUDIT_PAGE_SIZE = 50;

/**
 * `POST /audit` — list audit entries, newest first, cursor-paginated (spec §3.1).
 * The global response interceptor unwraps the HTTP envelope once; our services
 * unwrap the inner `data` payload, matching the rest of the codebase.
 */
export async function getAuditLogs(
  params: IAuditListParams = {},
): Promise<IPagination<IAuditLog>> {
  const req = await api.post("/audit", {
    limit: AUDIT_PAGE_SIZE,
    ...params,
  });
  return req.data as IPagination<IAuditLog>;
}

/** `POST /audit/retention` — current retention window in days (spec §3.2). */
export async function getAuditRetention(): Promise<IAuditRetention> {
  const req = await api.post("/audit/retention", {});
  return req.data as IAuditRetention;
}

/** `POST /audit/retention/update` — set the retention window (spec §3.3). */
export async function updateAuditRetention(
  data: IUpdateAuditRetention,
): Promise<IAuditRetention> {
  const req = await api.post("/audit/retention/update", data);
  return req.data as IAuditRetention;
}
