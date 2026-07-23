import api from "@/lib/api-client";
import {
  CreateVerificationPayload,
  PageVerificationInfo,
  RejectApprovalPayload,
  UpdateVerificationPayload,
  VerificationListPage,
  VerificationListParams,
} from "@/features/page-verification/types";

/**
 * Thin transport layer over the existing `/pages/*` verification endpoints.
 * Every route is POST with a JSON body and returns JSON; mutations resolve to
 * void (the client re-fetches info afterwards).
 */

export async function fetchVerificationInfo(
  pageId: string,
): Promise<PageVerificationInfo> {
  const req = await api.post<PageVerificationInfo>("/pages/verification-info", {
    pageId,
  });
  return req.data;
}

export async function createVerification(
  payload: CreateVerificationPayload,
): Promise<void> {
  await api.post("/pages/create-verification", payload);
}

export async function updateVerification(
  payload: UpdateVerificationPayload,
): Promise<void> {
  await api.post("/pages/update-verification", payload);
}

export async function deleteVerification(pageId: string): Promise<void> {
  await api.post("/pages/delete-verification", { pageId });
}

export async function verifyPage(pageId: string): Promise<void> {
  await api.post("/pages/verify", { pageId });
}

export async function submitForApproval(pageId: string): Promise<void> {
  await api.post("/pages/submit-for-approval", { pageId });
}

export async function rejectApproval(
  payload: RejectApprovalPayload,
): Promise<void> {
  await api.post("/pages/reject-approval", payload);
}

export async function markObsolete(pageId: string): Promise<void> {
  await api.post("/pages/mark-obsolete", { pageId });
}

export async function fetchVerificationList(
  params: VerificationListParams,
): Promise<VerificationListPage> {
  const req = await api.post<VerificationListPage>(
    "/pages/verifications",
    params,
  );
  return req.data;
}
