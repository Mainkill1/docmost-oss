import { atomWithStorage } from "jotai/utils";
import { SHIPPED_FEATURES } from "@/lib/features";

export type Tier = "free" | "standard" | "business" | "enterprise" | "local";

export type Entitlements = {
  cloud: boolean;
  tier: Tier;
  features: string[];
};

/**
 * Static entitlements for the self-hosted OSS build. The capability set is
 * fixed at build time (see @/lib/features) — there is no entitlement server.
 */
export const staticEntitlements: Entitlements = {
  cloud: false,
  tier: "local",
  features: SHIPPED_FEATURES,
};

export const entitlementAtom = atomWithStorage<Entitlements | null>(
  "entitlements",
  staticEntitlements,
);

/**
 * Drop-in replacement for the former server-backed query. Resolves
 * synchronously to the static self-hosted capability set — no network request.
 */
export function useEntitlements(): { data: Entitlements } {
  return { data: staticEntitlements };
}
