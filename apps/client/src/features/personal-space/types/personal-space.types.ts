import { ISpace } from "@/features/space/types/space.types.ts";

/**
 * A personal space is represented by the same space object used everywhere
 * else in the app; the `isPersonal` flag is what sets it apart. This alias
 * exists purely to make intent legible at call sites.
 */
export type IPersonalSpace = ISpace;

/** Payload for provisioning the caller's personal space. */
export interface ICreatePersonalSpaceInput {
  name?: string;
}

/** react-query cache key for the caller's own personal space. */
export const PERSONAL_SPACE_KEY = ["personal-space", "mine"] as const;
