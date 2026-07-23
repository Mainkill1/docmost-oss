/**
 * Cloud-only trial-expiry redirect/notification. No-op on the self-hosted
 * plane, which has no trial or billing flow.
 */
export const useTrialEndAction = () => {
  // intentionally empty for self-hosted
};
