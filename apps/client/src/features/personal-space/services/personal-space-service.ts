import api from "@/lib/api-client";
import {
  ICreatePersonalSpaceInput,
  IPersonalSpace,
} from "@/features/personal-space/types/personal-space.types.ts";

/**
 * Returns the caller's personal space, or `null` when they do not own one.
 * The owning user is resolved from the authenticated request, so the body
 * is intentionally empty.
 */
export async function fetchOwnPersonalSpace(): Promise<IPersonalSpace | null> {
  const req = await api.post<IPersonalSpace | null>("/personal-space/info", {});
  return req.data;
}

/**
 * Provisions a personal space for the caller and returns the created space.
 * The server enforces the one-per-user rule and makes the caller its admin.
 */
export async function provisionPersonalSpace(
  input: ICreatePersonalSpaceInput,
): Promise<IPersonalSpace> {
  const req = await api.post<IPersonalSpace>("/personal-space/create", input);
  return req.data;
}
