import { useMemo } from "react";
import { useLocation } from "react-router-dom";

export enum EEmbedMode {
  STANDALONE = "standalone",
  PLANE = "plane",
}

export const resolveEmbedMode = (search: string): EEmbedMode => {
  const embed = new URLSearchParams(search).get("embed");

  return embed === EEmbedMode.PLANE ? EEmbedMode.PLANE : EEmbedMode.STANDALONE;
};

export const useEmbedMode = () => {
  const location = useLocation();

  const mode = useMemo(() => resolveEmbedMode(location.search), [location.search]);

  return {
    mode,
    isEmbedded: mode !== EEmbedMode.STANDALONE,
    isPlaneEmbed: mode === EEmbedMode.PLANE,
    isStandalone: mode === EEmbedMode.STANDALONE,
  };
};
