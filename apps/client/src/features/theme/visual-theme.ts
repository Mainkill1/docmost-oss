export type VisualThemeId =
  | "default"
  | "paper-slate"
  | "mint-grid"
  | "harbor-blue"
  | "clay-rose"
  | "graphite-amber"
  | "aurora"
  | "neon-circuit"
  | "solar-flare"
  | "prism"
  | "terminal"
  | "neon-rave"
  // Hidden easter-egg theme. Never listed in a public picker; only revealed
  // (and activated) once the unlock sequence is entered. Kept in the id union so
  // it validates, persists and applies like any other theme.
  | "8520";

export type VisualThemeKind = "flat" | "decorated";
export type VisualThemeEffectsPreset =
  | "performance"
  | "balanced"
  | "fancy"
  | "custom";
type VisualThemePresetId = Exclude<VisualThemeEffectsPreset, "custom">;

export interface VisualThemeDefinition {
  id: VisualThemeId;
  label: string;
  kind: VisualThemeKind;
}

export interface VisualThemeCustomization {
  effectsPreset?: VisualThemeEffectsPreset;
  transparencyEnabled?: boolean;
  glassEnabled?: boolean;
  motionEnabled?: boolean;
  textWaveEnabled?: boolean;
  surfaceTransparency?: number;
  glassBlur?: number;
  motionSpeed?: number;
  dropdownOpacity?: number;
  waveIntensity?: number;
  waveSpeed?: number;
  waveWidth?: number;
  waveColor?: string;
  accentColor?: string;
  contentColor?: string;
  textColor?: string;
}

export interface EffectiveVisualThemeCustomization {
  effectsPreset: VisualThemeEffectsPreset;
  transparencyEnabled: boolean;
  glassEnabled: boolean;
  motionEnabled: boolean;
  textWaveEnabled: boolean;
  surfaceTransparency: number;
  glassBlur: number;
  motionSpeed: number;
  dropdownOpacity: number;
  waveIntensity: number;
  waveSpeed: number;
  waveWidth: number;
  waveColor: string;
  accentColor: string;
  contentColor: string;
  textColor: string;
}

export const VISUAL_THEME_STORAGE_KEY = "docmost.visualTheme";
export const VISUAL_THEME_CUSTOMIZATION_STORAGE_KEY =
  "docmost.visualTheme.customization";
// Persists whether the hidden easter-egg theme has been revealed. Once "1",
// the theme's swatch stays visible in every picker across reloads and tabs.
export const VISUAL_THEME_EASTER_EGG_STORAGE_KEY =
  "docmost.visualTheme.easterEggUnlocked";
export const DEFAULT_VISUAL_THEME: VisualThemeId = "default";

export const DEFAULT_VISUAL_THEME_CUSTOMIZATION: EffectiveVisualThemeCustomization =
  {
    effectsPreset: "balanced",
    transparencyEnabled: true,
    glassEnabled: true,
    motionEnabled: true,
    textWaveEnabled: false,
    surfaceTransparency: 91,
    glassBlur: 0,
    motionSpeed: 1,
    dropdownOpacity: 98,
    waveIntensity: 35,
    waveSpeed: 1,
    waveWidth: 28,
    waveColor: "",
    accentColor: "",
    contentColor: "",
    textColor: "",
  };

export const VISUAL_THEME_PRESETS: Record<
  VisualThemePresetId,
  VisualThemeCustomization
> = {
  performance: {
    effectsPreset: "performance",
    transparencyEnabled: false,
    glassEnabled: false,
    motionEnabled: false,
    textWaveEnabled: false,
    surfaceTransparency: 100,
    glassBlur: 0,
    motionSpeed: 0,
    dropdownOpacity: 100,
  },
  balanced: {
    effectsPreset: "balanced",
    transparencyEnabled: true,
    glassEnabled: true,
    motionEnabled: true,
    textWaveEnabled: false,
    surfaceTransparency: 91,
    glassBlur: 8,
    motionSpeed: 0.75,
    dropdownOpacity: 98,
    waveIntensity: 35,
    waveSpeed: 1,
    waveWidth: 28,
  },
  fancy: {
    effectsPreset: "fancy",
    transparencyEnabled: true,
    glassEnabled: true,
    motionEnabled: true,
    textWaveEnabled: true,
    surfaceTransparency: 84,
    glassBlur: 16,
    motionSpeed: 0.75,
    dropdownOpacity: 96,
    waveIntensity: 46,
    waveSpeed: 0.8,
    waveWidth: 32,
  },
};

export const VISUAL_THEMES: VisualThemeDefinition[] = [
  { id: "default", label: "Default", kind: "flat" },
  { id: "paper-slate", label: "Paper Slate", kind: "flat" },
  { id: "mint-grid", label: "Mint Grid", kind: "flat" },
  { id: "harbor-blue", label: "Harbor Blue", kind: "flat" },
  { id: "clay-rose", label: "Clay Rose", kind: "flat" },
  { id: "graphite-amber", label: "Graphite Amber", kind: "flat" },
  { id: "aurora", label: "Aurora", kind: "decorated" },
  { id: "neon-circuit", label: "Neon Circuit", kind: "decorated" },
  { id: "solar-flare", label: "Solar Flare", kind: "decorated" },
  { id: "prism", label: "Prism", kind: "decorated" },
  { id: "terminal", label: "Terminal", kind: "decorated" },
  { id: "neon-rave", label: "Neon Rave", kind: "decorated" },
  // Hidden themes are appended last so the public picker order (and its swatch
  // grid) is unaffected. Keep new visible themes above this line.
  // "8520" is a deep-fried golden nugget easter egg — an intentionally opaque
  // id/label that stays out of every public picker until it is unlocked.
  { id: "8520", label: "8520", kind: "decorated" },
];

// Ids that are registered (so they validate, persist and apply) but must never
// appear in a user-facing picker until explicitly revealed.
export const HIDDEN_VISUAL_THEME_IDS: readonly VisualThemeId[] = ["8520"];

export function isHiddenVisualTheme(themeId: VisualThemeId): boolean {
  return HIDDEN_VISUAL_THEME_IDS.includes(themeId);
}

// The list every user-facing picker renders by default. Hidden themes are
// filtered out here so no picker can accidentally expose them.
export const PUBLIC_VISUAL_THEMES: VisualThemeDefinition[] = VISUAL_THEMES.filter(
  (theme) => !isHiddenVisualTheme(theme.id),
);

// The hidden theme the unlock gesture reveals + activates.
export const EASTER_EGG_VISUAL_THEME_ID: VisualThemeId = "8520";

// The unlock combination, expressed as the (public) theme ids the user picks in
// order. In the picker's display order these are indexes 8, 5, 2, 0:
//   solar-flare (8) -> graphite-amber (5) -> mint-grid (2) -> default (0).
export const EASTER_EGG_UNLOCK_SEQUENCE: readonly VisualThemeId[] = [
  "solar-flare",
  "graphite-amber",
  "mint-grid",
  "default",
];

// Module-level ring buffer so the combination survives menus opening/closing and
// works across every picker surface that routes selections through
// recordVisualThemeSelectionForEasterEgg.
let easterEggSelections: VisualThemeId[] = [];

function easterEggSequenceMatches(): boolean {
  return (
    easterEggSelections.length === EASTER_EGG_UNLOCK_SEQUENCE.length &&
    easterEggSelections.every(
      (theme, index) => theme === EASTER_EGG_UNLOCK_SEQUENCE[index],
    )
  );
}

/**
 * Record a user's visual-theme selection and report whether it just completed
 * the secret combination. When it returns true the caller should reveal +
 * activate {@link EASTER_EGG_VISUAL_THEME_ID} instead of the theme that was
 * picked. The hidden theme itself never participates in (or resets) the buffer.
 */
export function recordVisualThemeSelectionForEasterEgg(
  themeId: VisualThemeId,
): boolean {
  if (isHiddenVisualTheme(themeId)) return false;

  easterEggSelections.push(themeId);
  if (easterEggSelections.length > EASTER_EGG_UNLOCK_SEQUENCE.length) {
    easterEggSelections = easterEggSelections.slice(
      -EASTER_EGG_UNLOCK_SEQUENCE.length,
    );
  }

  if (easterEggSequenceMatches()) {
    easterEggSelections = [];
    return true;
  }
  return false;
}

const visualThemeIds = new Set<VisualThemeId>(
  VISUAL_THEMES.map((theme) => theme.id),
);
const visualThemeEffectsPresets = new Set<VisualThemeEffectsPreset>([
  "performance",
  "balanced",
  "fancy",
  "custom",
]);

const themeMotion: Partial<
  Record<
    VisualThemeId,
    {
      app?: { name: string; seconds: number; timing: string };
      decor?: { name: string; seconds: number; timing: string };
    }
  >
> = {
  aurora: {
    app: { name: "docmost-bg-shift", seconds: 110, timing: "ease-in-out" },
    decor: {
      name: "docmost-decor-drift",
      seconds: 140,
      timing: "ease-in-out",
    },
  },
  "neon-circuit": {
    app: { name: "docmost-bg-shift", seconds: 100, timing: "ease-in-out" },
    decor: { name: "docmost-circuit-pan", seconds: 120, timing: "linear" },
  },
  "solar-flare": {
    app: { name: "docmost-bg-shift", seconds: 105, timing: "ease-in-out" },
    decor: {
      name: "docmost-decor-drift",
      seconds: 130,
      timing: "ease-in-out",
    },
  },
  prism: {
    app: { name: "docmost-bg-shift", seconds: 95, timing: "ease-in-out" },
    decor: {
      name: "docmost-decor-drift",
      seconds: 120,
      timing: "ease-in-out",
    },
  },
  terminal: {
    app: { name: "docmost-bg-shift", seconds: 115, timing: "ease-in-out" },
    decor: { name: "docmost-circuit-pan", seconds: 140, timing: "linear" },
  },
  "neon-rave": {
    app: { name: "docmost-bg-shift", seconds: 80, timing: "ease-in-out" },
    decor: { name: "docmost-neon-rave", seconds: 90, timing: "ease-in-out" },
  },
  "8520": {
    app: { name: "docmost-bg-shift", seconds: 120, timing: "ease-in-out" },
    decor: { name: "docmost-decor-drift", seconds: 150, timing: "ease-in-out" },
  },
};

function isVisualThemeId(value: string | null): value is VisualThemeId {
  return !!value && visualThemeIds.has(value as VisualThemeId);
}

function clamp(value: unknown, min: number, max: number) {
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric)) return undefined;
  return Math.min(max, Math.max(min, numeric));
}

function sanitizeColor(value: unknown) {
  if (typeof value !== "string") return undefined;
  const color = value.trim();
  return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(color) ? color : undefined;
}

function sanitizeBoolean(value: unknown) {
  return typeof value === "boolean" ? value : undefined;
}

function sanitizeEffectsPreset(value: unknown) {
  if (typeof value !== "string") return undefined;
  return visualThemeEffectsPresets.has(value as VisualThemeEffectsPreset)
    ? (value as VisualThemeEffectsPreset)
    : undefined;
}

function normalizeCustomization(value: unknown): VisualThemeCustomization {
  if (!value || typeof value !== "object") return {};
  const input = value as VisualThemeCustomization;
  const customization: VisualThemeCustomization = {};

  const effectsPreset = sanitizeEffectsPreset(input.effectsPreset);
  if (effectsPreset) customization.effectsPreset = effectsPreset;

  const transparencyEnabled = sanitizeBoolean(input.transparencyEnabled);
  if (transparencyEnabled !== undefined) {
    customization.transparencyEnabled = transparencyEnabled;
  }

  const glassEnabled = sanitizeBoolean(input.glassEnabled);
  if (glassEnabled !== undefined) customization.glassEnabled = glassEnabled;

  const motionEnabled = sanitizeBoolean(input.motionEnabled);
  if (motionEnabled !== undefined) customization.motionEnabled = motionEnabled;

  const textWaveEnabled = sanitizeBoolean(input.textWaveEnabled);
  if (textWaveEnabled !== undefined) {
    customization.textWaveEnabled = textWaveEnabled;
  }

  const surfaceTransparency = clamp(input.surfaceTransparency, 45, 100);
  if (surfaceTransparency !== undefined) {
    customization.surfaceTransparency = surfaceTransparency;
  }

  const glassBlur = clamp(input.glassBlur, 0, 24);
  if (glassBlur !== undefined) {
    customization.glassBlur = glassBlur;
  }

  const motionSpeed = clamp(input.motionSpeed, 0, 2);
  if (motionSpeed !== undefined) {
    customization.motionSpeed = motionSpeed;
  }

  const dropdownOpacity = clamp(input.dropdownOpacity, 85, 100);
  if (dropdownOpacity !== undefined) {
    customization.dropdownOpacity = dropdownOpacity;
  }

  const waveIntensity = clamp(input.waveIntensity, 0, 100);
  if (waveIntensity !== undefined) {
    customization.waveIntensity = waveIntensity;
  }

  const waveSpeed = clamp(input.waveSpeed, 0.25, 3);
  if (waveSpeed !== undefined) {
    customization.waveSpeed = waveSpeed;
  }

  const waveWidth = clamp(input.waveWidth, 12, 60);
  if (waveWidth !== undefined) {
    customization.waveWidth = waveWidth;
  }

  const waveColor = sanitizeColor(input.waveColor);
  if (waveColor) customization.waveColor = waveColor;

  const accentColor = sanitizeColor(input.accentColor);
  if (accentColor) customization.accentColor = accentColor;

  const contentColor = sanitizeColor(input.contentColor);
  if (contentColor) customization.contentColor = contentColor;

  const textColor = sanitizeColor(input.textColor);
  if (textColor) customization.textColor = textColor;

  return customization;
}

function getThemeDefinition(themeId: VisualThemeId) {
  return (
    VISUAL_THEMES.find((theme) => theme.id === themeId) ?? VISUAL_THEMES[0]
  );
}

function getThemeDefaultBlur(themeId: VisualThemeId) {
  return getThemeDefinition(themeId).kind === "decorated" ? 14 : 0;
}

function formatAnimation(
  animation: { name: string; seconds: number; timing: string } | undefined,
  motionSpeed: number,
) {
  if (!animation || motionSpeed <= 0) return "none";
  const seconds = Math.round((animation.seconds / motionSpeed) * 10) / 10;
  return `${animation.name} ${seconds}s ${animation.timing} infinite alternate`;
}

function clearCustomizationStyles(root: HTMLElement) {
  [
    "--docmost-glass-surface",
    "--docmost-glass-surface-strong",
    "--docmost-glass-surface-muted",
    "--docmost-glass-blur",
    "--docmost-glass-filter",
    "--docmost-dropdown-surface",
    "--docmost-dropdown-filter",
    "--docmost-wave-color",
    "--docmost-wave-intensity",
    "--docmost-wave-speed",
    "--docmost-wave-width",
    "--docmost-accent",
    "--docmost-content-surface",
    "--docmost-content-surface-muted",
    "--docmost-elevated-surface",
    "--docmost-input-surface",
    "--docmost-text",
    "--docmost-nav-strong",
    "--docmost-app-animation",
    "--docmost-decor-animation",
  ].forEach((property) => root.style.removeProperty(property));
  root.removeAttribute("data-docmost-effects");
  root.removeAttribute("data-docmost-wave");
}

export function getEffectiveVisualThemeCustomization(
  customization: VisualThemeCustomization,
  themeId: VisualThemeId,
): EffectiveVisualThemeCustomization {
  const preset =
    customization.effectsPreset ?? DEFAULT_VISUAL_THEME_CUSTOMIZATION.effectsPreset;

  return {
    ...DEFAULT_VISUAL_THEME_CUSTOMIZATION,
    effectsPreset: preset,
    glassBlur: customization.glassBlur ?? getThemeDefaultBlur(themeId),
    ...customization,
    transparencyEnabled:
      customization.transparencyEnabled ??
      DEFAULT_VISUAL_THEME_CUSTOMIZATION.transparencyEnabled,
    glassEnabled:
      customization.glassEnabled ?? DEFAULT_VISUAL_THEME_CUSTOMIZATION.glassEnabled,
    motionEnabled:
      customization.motionEnabled ??
      DEFAULT_VISUAL_THEME_CUSTOMIZATION.motionEnabled,
    textWaveEnabled:
      customization.textWaveEnabled ??
      DEFAULT_VISUAL_THEME_CUSTOMIZATION.textWaveEnabled,
    accentColor: customization.accentColor ?? "",
    contentColor: customization.contentColor ?? "",
    textColor: customization.textColor ?? "",
    waveColor: customization.waveColor ?? "",
  };
}

export function getStoredVisualTheme(): VisualThemeId {
  if (typeof window === "undefined") return DEFAULT_VISUAL_THEME;
  const stored = window.localStorage.getItem(VISUAL_THEME_STORAGE_KEY);
  return isVisualThemeId(stored) ? stored : DEFAULT_VISUAL_THEME;
}

export function isEasterEggUnlocked(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.localStorage.getItem(VISUAL_THEME_EASTER_EGG_STORAGE_KEY) === "1"
  );
}

export function persistEasterEggUnlocked() {
  if (typeof window === "undefined") return;
  if (isEasterEggUnlocked()) return;
  window.localStorage.setItem(VISUAL_THEME_EASTER_EGG_STORAGE_KEY, "1");
  window.dispatchEvent(
    new CustomEvent("docmost-visual-theme-change", {
      detail: { easterEggUnlocked: true },
    }),
  );
}

export function getStoredVisualThemeCustomization(): VisualThemeCustomization {
  if (typeof window === "undefined") return {};
  const stored = window.localStorage.getItem(
    VISUAL_THEME_CUSTOMIZATION_STORAGE_KEY,
  );
  if (!stored) return {};

  try {
    return normalizeCustomization(JSON.parse(stored));
  } catch {
    return {};
  }
}

export function applyVisualThemeCustomization(
  customization: VisualThemeCustomization,
  themeId: VisualThemeId = getStoredVisualTheme(),
) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const normalized = normalizeCustomization(customization);
  const effective = getEffectiveVisualThemeCustomization(normalized, themeId);

  clearCustomizationStyles(root);
  root.setAttribute("data-docmost-effects", effective.effectsPreset);

  if (effective.transparencyEnabled) {
    const strong = effective.surfaceTransparency;
    const base = Math.max(45, strong - 7);
    const muted = Math.max(45, strong - 9);
    root.style.setProperty(
      "--docmost-glass-surface",
      `color-mix(in srgb, var(--docmost-content-surface) ${base}%, transparent)`,
    );
    root.style.setProperty(
      "--docmost-glass-surface-strong",
      `color-mix(in srgb, var(--docmost-content-surface) ${strong}%, transparent)`,
    );
    root.style.setProperty(
      "--docmost-glass-surface-muted",
      `color-mix(in srgb, var(--docmost-content-surface-muted) ${muted}%, transparent)`,
    );
  } else {
    root.style.setProperty(
      "--docmost-glass-surface",
      "var(--docmost-content-surface)",
    );
    root.style.setProperty(
      "--docmost-glass-surface-strong",
      "var(--docmost-content-surface)",
    );
    root.style.setProperty(
      "--docmost-glass-surface-muted",
      "var(--docmost-content-surface-muted)",
    );
  }

  root.style.setProperty("--docmost-glass-blur", `${effective.glassBlur}px`);
  root.style.setProperty(
    "--docmost-glass-filter",
    effective.glassEnabled && effective.glassBlur > 0
      ? `blur(${effective.glassBlur}px) saturate(1.12)`
      : "none",
  );
  root.style.setProperty(
    "--docmost-dropdown-surface",
    `color-mix(in srgb, var(--docmost-content-surface) ${effective.dropdownOpacity}%, transparent)`,
  );
  root.style.setProperty(
    "--docmost-dropdown-filter",
    effective.glassEnabled && effective.dropdownOpacity < 100
      ? "blur(6px) saturate(1.04)"
      : "none",
  );

  const motion = themeMotion[themeId];
  const motionSpeed = effective.motionEnabled ? effective.motionSpeed : 0;
  root.style.setProperty(
    "--docmost-app-animation",
    formatAnimation(motion?.app, motionSpeed),
  );
  root.style.setProperty(
    "--docmost-decor-animation",
    formatAnimation(motion?.decor, motionSpeed),
  );

  if (effective.textWaveEnabled) {
    const waveSpeed = Math.round((12 / effective.waveSpeed) * 10) / 10;
    root.setAttribute("data-docmost-wave", "on");
    root.style.setProperty(
      "--docmost-wave-color",
      effective.waveColor || "var(--docmost-accent)",
    );
    root.style.setProperty(
      "--docmost-wave-intensity",
      `${effective.waveIntensity}%`,
    );
    root.style.setProperty("--docmost-wave-speed", `${waveSpeed}s`);
    root.style.setProperty("--docmost-wave-width", `${effective.waveWidth}%`);
  }

  if (normalized.accentColor) {
    root.style.setProperty("--docmost-accent", normalized.accentColor);
  }

  if (normalized.contentColor) {
    root.style.setProperty(
      "--docmost-content-surface",
      `color-mix(in srgb, ${normalized.contentColor} 92%, transparent)`,
    );
    root.style.setProperty(
      "--docmost-content-surface-muted",
      `color-mix(in srgb, ${normalized.contentColor} 82%, transparent)`,
    );
    root.style.setProperty(
      "--docmost-elevated-surface",
      `color-mix(in srgb, ${normalized.contentColor} 94%, transparent)`,
    );
    root.style.setProperty(
      "--docmost-input-surface",
      `color-mix(in srgb, ${normalized.contentColor} 96%, transparent)`,
    );
  }

  if (normalized.textColor) {
    root.style.setProperty("--docmost-text", normalized.textColor);
    root.style.setProperty("--docmost-nav-strong", normalized.textColor);
  }
}

export function applyStoredVisualThemeCustomization(
  themeId = getStoredVisualTheme(),
) {
  applyVisualThemeCustomization(getStoredVisualThemeCustomization(), themeId);
}

export function applyVisualTheme(themeId: VisualThemeId) {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("data-docmost-theme", themeId);
  applyStoredVisualThemeCustomization(themeId);
}

export function initializeVisualTheme() {
  applyVisualTheme(getStoredVisualTheme());
}

export function persistVisualTheme(themeId: VisualThemeId) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(VISUAL_THEME_STORAGE_KEY, themeId);
  applyVisualTheme(themeId);
  window.dispatchEvent(
    new CustomEvent("docmost-visual-theme-change", {
      detail: { themeId },
    }),
  );
  if (window.parent !== window) {
    window.parent.postMessage(
      { type: "plane:visual-theme-change", theme: themeId },
      window.location.origin,
    );
  }
}

export function publishSharedColorScheme(mode: "light" | "dark" | "auto") {
  if (typeof window === "undefined") return;
  const planeMode = mode === "auto" ? "system" : mode;
  window.localStorage.setItem("theme", planeMode);
  window.localStorage.setItem("mantine-color-scheme-value", mode);
  window.localStorage.setItem("docmost.colorSchemeUpdatedAt", new Date().toISOString());
  if (window.parent !== window) {
    window.parent.postMessage(
      {
        type: "plane:color-scheme-change",
        theme: planeMode,
      },
      window.location.origin,
    );
  }
}

export function persistVisualThemeCustomization(
  customization: VisualThemeCustomization,
) {
  if (typeof window === "undefined") return;
  const normalized = normalizeCustomization(customization);
  window.localStorage.setItem(
    VISUAL_THEME_CUSTOMIZATION_STORAGE_KEY,
    JSON.stringify(normalized),
  );
  applyVisualThemeCustomization(normalized);
  window.dispatchEvent(
    new CustomEvent("docmost-visual-theme-change", {
      detail: { themeId: getStoredVisualTheme(), customization: normalized },
    }),
  );
}

export function resetVisualThemeCustomization() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(VISUAL_THEME_CUSTOMIZATION_STORAGE_KEY);
  applyStoredVisualThemeCustomization();
  window.dispatchEvent(
    new CustomEvent("docmost-visual-theme-change", {
      detail: { themeId: getStoredVisualTheme(), customization: {} },
    }),
  );
}
