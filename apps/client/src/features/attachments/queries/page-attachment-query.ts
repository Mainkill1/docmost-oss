import { useMutation, useQuery } from "@tanstack/react-query";
import {
  deleteAttachment,
  getAttachmentHistory,
  listAllPageAttachments,
  logAttachmentAction,
  renameAttachment,
} from "@/features/attachments/services/page-attachment-service";
import { queryClient } from "@/main.tsx";

export function usePageAttachmentsQuery(pageId?: string) {
  return useQuery({
    queryKey: ["page-attachments", pageId],
    queryFn: () =>
      listAllPageAttachments({ pageId: pageId as string, limit: 100 }),
    enabled: !!pageId,
  });
}

export function useAttachmentHistoryQuery(attachmentId?: string) {
  return useQuery({
    queryKey: ["attachment-history", attachmentId],
    queryFn: () => getAttachmentHistory(attachmentId),
    enabled: !!attachmentId,
  });
}

export function useRenameAttachmentMutation(pageId?: string) {
  return useMutation({
    mutationFn: renameAttachment,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["page-attachments", pageId] });
    },
  });
}

export function useDeleteAttachmentMutation(pageId?: string) {
  return useMutation({
    mutationFn: deleteAttachment,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["page-attachments", pageId] });
    },
  });
}

export function useLogAttachmentActionMutation() {
  return useMutation({
    mutationFn: ({
      attachmentId,
      action,
    }: {
      attachmentId: string;
      action: "download" | "copy-link" | "permission-viewed";
    }) => logAttachmentAction(attachmentId, action),
  });
}
