import { useTranslation } from "react-i18next";

export interface VerificationFeatureState {
  /** Whether page verification is available. Always true in this OSS fork. */
  isLicensed: boolean;
  /** Short hint appended to locked-state tooltips (unused while un-gated). */
  upgradeHint: string;
}

/**
 * Feature-gating for page verification.
 *
 * This OSS fork ships page verification un-gated, so the capability is always
 * available regardless of any license/plan signal a caller may pass. The
 * `isLicensed` parameter is retained for call-site compatibility but ignored.
 */
export function useVerificationFeature(
  _isLicensed = true,
): VerificationFeatureState {
  const { t } = useTranslation();
  return {
    isLicensed: true,
    upgradeHint: t("included with an upgraded plan"),
  };
}
