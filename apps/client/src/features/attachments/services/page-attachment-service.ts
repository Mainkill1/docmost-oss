import api from "@/lib/api-client";
import { IAttachment } from "@/features/attachments/types/attachment.types";

function unwrapData<T>(response: T | { data: T }): T {
  return response && typeof response === "object" && "data" in response
    ? (response as { data: T }).data
    : (response as T);
}

export interface IPageAttachment extends IAttachment {
  creator?: {
    id: string;
    name?: string;
    email?: string;
    avatarUrl?: string;
  };
  permissions?: {
    mode: "inherited";
    source: "page";
  };
}

export interface IAttachmentHistoryEntry {
  id: string;
  event: string;
  resourceId: string;
  actorId?: string;
  actorType: "user" | "system" | "api_key";
  changes?: Record<string, any>;
  metadata?: Record<string, any>;
  createdAt: string;
  actor?: {
    id: string;
    name?: string;
    email?: string;
    avatarUrl?: string;
  };
}

export async function listPageAttachments(params: {
  pageId: string;
  cursor?: string;
  limit?: number;
}): Promise<{
  items: IPageAttachment[];
  meta: { nextCursor?: string | null };
}> {
  const response = await api.post("/files/page", params);
  return unwrapData(response);
}

export async function listAllPageAttachments(params: {
  pageId: string;
  limit?: number;
}): Promise<{ items: IPageAttachment[]; meta: { nextCursor: null } }> {
  const limit = Math.min(Math.max(params.limit ?? 100, 1), 100);
  const items: IPageAttachment[] = [];
  let cursor: string | undefined;

  do {
    const page = await listPageAttachments({
      pageId: params.pageId,
      cursor,
      limit,
    });
    items.push(...page.items);
    cursor = page.meta.nextCursor ?? undefined;
  } while (cursor);

  return { items, meta: { nextCursor: null } };
}

export async function renameAttachment(params: {
  attachmentId: string;
  fileName: string;
}): Promise<IPageAttachment> {
  const response = await api.post("/files/rename", params);
  return unwrapData(response);
}

export async function deleteAttachment(
  attachmentId: string,
): Promise<IPageAttachment> {
  const response = await api.post("/files/delete", { attachmentId });
  return unwrapData(response);
}

export async function getAttachmentHistory(
  attachmentId: string,
): Promise<{ items: IAttachmentHistoryEntry[] }> {
  const response = await api.post("/files/history", { attachmentId });
  return unwrapData(response);
}

export async function logAttachmentAction(
  attachmentId: string,
  action: "download" | "copy-link" | "permission-viewed",
): Promise<void> {
  await api.post("/files/log-action", { attachmentId, action });
}
