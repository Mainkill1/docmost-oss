import { useCallback, useEffect, useState } from "react";
import {
  getEffectiveVisualThemeCustomization,
  getStoredVisualTheme,
  getStoredVisualThemeCustomization,
  persistVisualTheme,
  persistVisualThemeCustomization,
  resetVisualThemeCustomization,
  VISUAL_THEMES,
  VisualThemeCustomization,
  VisualThemeId,
} from "@/features/theme/visual-theme";

export function useVisualTheme() {
  const [visualTheme, setVisualThemeState] =
    useState<VisualThemeId>(getStoredVisualTheme);
  const [customization, setCustomizationState] =
    useState<VisualThemeCustomization>(getStoredVisualThemeCustomization);

  useEffect(() => {
    const syncTheme = () => {
      setVisualThemeState(getStoredVisualTheme());
      setCustomizationState(getStoredVisualThemeCustomization());
    };

    window.addEventListener("storage", syncTheme);
    window.addEventListener("docmost-visual-theme-change", syncTheme);

    return () => {
      window.removeEventListener("storage", syncTheme);
      window.removeEventListener("docmost-visual-theme-change", syncTheme);
    };
  }, []);

  const setVisualTheme = useCallback((themeId: VisualThemeId) => {
    persistVisualTheme(themeId);
    setVisualThemeState(themeId);
  }, []);

  const setCustomization = useCallback(
    (
      value:
        | VisualThemeCustomization
        | ((current: VisualThemeCustomization) => VisualThemeCustomization),
    ) => {
      const current = getStoredVisualThemeCustomization();
      const next = typeof value === "function" ? value(current) : value;
      persistVisualThemeCustomization(next);
      setCustomizationState(getStoredVisualThemeCustomization());
    },
    [],
  );

  const resetCustomization = useCallback(() => {
    resetVisualThemeCustomization();
    setCustomizationState({});
  }, []);

  return {
    visualTheme,
    setVisualTheme,
    visualThemes: VISUAL_THEMES,
    customization,
    effectiveCustomization: getEffectiveVisualThemeCustomization(
      customization,
      visualTheme,
    ),
    setCustomization,
    resetCustomization,
  };
}
