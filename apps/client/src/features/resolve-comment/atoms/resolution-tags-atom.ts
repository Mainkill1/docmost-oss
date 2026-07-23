import { atom } from "jotai";
import { ResolutionTag } from "@/features/resolve-comment/types";

/**
 * Session-scoped map of commentId -> chosen decision tag.
 *
 * This is a client-side stand-in for a server-persisted field (see the
 * TODO(cleanroom) in the api layer). It lets the acting user's session remember
 * "why" a thread was resolved without inventing a server contract.
 */
export const resolutionTagsAtom = atom<Record<string, ResolutionTag>>({});
