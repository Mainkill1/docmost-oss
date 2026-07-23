import api from "@/lib/api-client";
import {
  ResolveThreadRequest,
  ResolvedCommentResponse,
} from "@/features/resolve-comment/types";

/**
 * Toggle a thread's resolution via the existing endpoint (spec §3).
 *
 * A single POST toggles both directions; the caller sends the desired absolute
 * state (`resolved`), never a blind flip, so duplicate clicks converge (spec §7).
 *
 * TODO(cleanroom): our decision-tag differentiation ("Fixed" / "Won't do" /
 * "Answered" / "Duplicate", synthesis §4) is captured and shown client-side only.
 * Persisting it — and broadcasting it in the real-time comment event — needs a
 * server field on this endpoint that the behavior spec does not define. Until then
 * the tag lives in session state (see atoms/resolution-tags-atom).
 */
export async function resolveThread(
  data: ResolveThreadRequest,
): Promise<ResolvedCommentResponse> {
  const res = await api.post<ResolvedCommentResponse>("/comments/resolve", data);
  return res.data;
}
