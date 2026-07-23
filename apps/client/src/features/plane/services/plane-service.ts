import api from "@/lib/api-client";
import { IPlaneReference } from "@/features/plane/types/plane.types";

function unwrapData<T>(response: T | { data: T }): T {
  return response && typeof response === "object" && "data" in response
    ? (response as { data: T }).data
    : (response as T);
}

export async function resolvePlaneReference(
  url: string,
): Promise<IPlaneReference> {
  const response = await api.post<IPlaneReference | { data: IPlaneReference }>(
    "/plane/resolve",
    { url },
  );
  return unwrapData<IPlaneReference>(response as any);
}

export async function searchPlaneReferences(params: {
  query: string;
  type?: "workspace" | "project" | "issue" | "cycle" | "module" | "page" | "view" | "all";
  limit?: number;
}): Promise<IPlaneReference[]> {
  const response = await api.post<
    IPlaneReference[] | { data: IPlaneReference[] }
  >("/plane/search", params);
  return unwrapData<IPlaneReference[]>(response as any);
}
