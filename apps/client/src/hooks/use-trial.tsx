/**
 * Trial state for the self-hosted OSS build. There is no billing/trial plane
 * here, so there is never an active trial.
 */
export const useTrial = () => {
  return { isTrial: false, trialDaysLeft: null as number | null };
};

export default useTrial;
