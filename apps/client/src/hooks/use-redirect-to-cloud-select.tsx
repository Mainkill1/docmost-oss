/**
 * Cloud-only workspace-select redirect. No-op on the self-hosted plane, which
 * has a single workspace and no cloud workspace picker.
 */
export const useRedirectToCloudSelect = () => {
  // intentionally empty for self-hosted
};
