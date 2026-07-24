import { useCallback, useEffect, useMemo, useState } from "react";
import {
  EASTER_EGG_VISUAL_THEME_ID,
  getEffectiveVisualThemeCustomization,
  getStoredVisualTheme,
  getStoredVisualThemeCustomization,
  isEasterEggUnlocked,
  isHiddenVisualTheme,
  persistEasterEggUnlocked,
  persistVisualTheme,
  persistVisualThemeCustomization,
  PUBLIC_VISUAL_THEMES,
  recordVisualThemeSelectionForEasterEgg,
  resetVisualThemeCustomization,
  VISUAL_THEMES,
  VisualThemeCustomization,
  VisualThemeId,
} from "@/features/theme/visual-theme";

// The easter egg counts as revealed once the unlock flag is set, or whenever the
// hidden theme is already the active one (e.g. persisted from a prior session).
function computeEasterEggUnlocked(): boolean {
  return isEasterEggUnlocked() || isHiddenVisualTheme(getStoredVisualTheme());
}

export function useVisualTheme() {
  const [visualTheme, setVisualThemeState] =
    useState<VisualThemeId>(getStoredVisualTheme);
  const [customization, setCustomizationState] =
    useState<VisualThemeCustomization>(getStoredVisualThemeCustomization);
  const [easterEggUnlocked, setEasterEggUnlocked] = useState<boolean>(
    computeEasterEggUnlocked,
  );

  useEffect(() => {
    const syncTheme = () => {
      setVisualThemeState(getStoredVisualTheme());
      setCustomizationState(getStoredVisualThemeCustomization());
      setEasterEggUnlocked(computeEasterEggUnlocked());
    };

    window.addEventListener("storage", syncTheme);
    window.addEventListener("docmost-visual-theme-change", syncTheme);

    return () => {
      window.removeEventListener("storage", syncTheme);
      window.removeEventListener("docmost-visual-theme-change", syncTheme);
    };
  }, []);

  const setVisualTheme = useCallback((themeId: VisualThemeId) => {
    // Route every selection through the easter-egg detector first. Completing
    // the secret combination reveals + activates the hidden theme instead of
    // applying the theme that was just picked.
    if (recordVisualThemeSelectionForEasterEgg(themeId)) {
      persistEasterEggUnlocked();
      setEasterEggUnlocked(true);
      persistVisualTheme(EASTER_EGG_VISUAL_THEME_ID);
      setVisualThemeState(EASTER_EGG_VISUAL_THEME_ID);
      return;
    }
    persistVisualTheme(themeId);
    setVisualThemeState(themeId);
  }, []);

  // Public swatches by default; the hidden theme is appended only once unlocked.
  const visualThemes = useMemo(
    () => (easterEggUnlocked ? VISUAL_THEMES : PUBLIC_VISUAL_THEMES),
    [easterEggUnlocked],
  );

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
    visualThemes,
    easterEggUnlocked,
    customization,
    effectiveCustomization: getEffectiveVisualThemeCustomization(
      customization,
      visualTheme,
    ),
    setCustomization,
    resetCustomization,
  };
}
