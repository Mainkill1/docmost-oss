import {
  Button,
  ColorInput,
  Divider,
  Group,
  MantineColorScheme,
  Select,
  SegmentedControl,
  Slider,
  Stack,
  Switch,
  Text,
  useMantineColorScheme,
} from "@mantine/core";
import { useTranslation } from "react-i18next";
import { useVisualTheme } from "@/features/theme/use-visual-theme";
import {
  VisualThemeCustomization,
  VisualThemeEffectsPreset,
  VisualThemeId,
  VISUAL_THEME_PRESETS,
  publishSharedColorScheme,
} from "@/features/theme/visual-theme";

type VisualThemePresetId = Exclude<VisualThemeEffectsPreset, "custom">;

const colorSwatches = [
  "#3b82f6",
  "#06b6d4",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#ec4899",
  "#8b5cf6",
  "#111827",
  "#f8fafc",
];

export function ThemeAside() {
  const { t } = useTranslation();
  const { colorScheme, setColorScheme } = useMantineColorScheme();
  const {
    visualTheme,
    setVisualTheme,
    visualThemes,
    customization,
    effectiveCustomization,
    setCustomization,
    resetCustomization,
  } = useVisualTheme();

  const patchCustomization = (patch: VisualThemeCustomization) => {
    setCustomization((current) => ({
      ...current,
      effectsPreset: patch.effectsPreset ?? "custom",
      ...patch,
    }));
  };

  const clearCustomization = (key: keyof VisualThemeCustomization) => {
    setCustomization((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const applyPreset = (effectsPreset: VisualThemePresetId) => {
    patchCustomization(VISUAL_THEME_PRESETS[effectsPreset]);
  };

  return (
    <Stack gap="md">
      <Text size="sm" c="dimmed">
        {t(
          "Theme changes are stored locally in this browser and are not saved to the server.",
        )}
      </Text>

      <SegmentedControl
        value={colorScheme}
        onChange={(value) => {
          const mode = value as MantineColorScheme;
          setColorScheme(mode);
          publishSharedColorScheme(mode);
        }}
        data={[
          { value: "light", label: t("Light") },
          { value: "dark", label: t("Dark") },
          { value: "auto", label: t("System") },
        ]}
      />

      <Select
        label={t("Visual theme")}
        data={visualThemes.map((theme) => ({
          value: theme.id,
          label: t(theme.label),
        }))}
        value={visualTheme}
        onChange={(value) => value && setVisualTheme(value as VisualThemeId)}
        allowDeselect={false}
        checkIconPosition="right"
      />

      <Divider />

      <SegmentedControl
        value={effectiveCustomization.effectsPreset}
        onChange={(value) => {
          if (value !== "custom") applyPreset(value as VisualThemePresetId);
        }}
        data={[
          { value: "performance", label: t("Performance") },
          { value: "balanced", label: t("Balanced") },
          { value: "fancy", label: t("Fancy") },
          { value: "custom", label: t("Custom") },
        ]}
      />

      <ThemeSwitch
        label={t("Transparency")}
        description={t("Let page surfaces show the animated background.")}
        checked={effectiveCustomization.transparencyEnabled}
        onChange={(transparencyEnabled) =>
          patchCustomization({ transparencyEnabled })
        }
      />

      <ThemeSwitch
        label={t("Glass")}
        description={t("Blur page surfaces for a frosted effect.")}
        checked={effectiveCustomization.glassEnabled}
        onChange={(glassEnabled) => patchCustomization({ glassEnabled })}
      />

      <ThemeSwitch
        label={t("Motion")}
        description={t("Animate decorated theme backgrounds.")}
        checked={effectiveCustomization.motionEnabled}
        onChange={(motionEnabled) => patchCustomization({ motionEnabled })}
      />

      <ThemeSwitch
        label={t("Text wave")}
        description={t("Move a subtle highlight through text and borders.")}
        checked={effectiveCustomization.textWaveEnabled}
        onChange={(textWaveEnabled) => patchCustomization({ textWaveEnabled })}
      />

      <ThemeSlider
        label={t("Surface transparency")}
        value={effectiveCustomization.surfaceTransparency}
        min={45}
        max={100}
        step={1}
        suffix="%"
        onChange={(value) => patchCustomization({ surfaceTransparency: value })}
        onClear={() => clearCustomization("surfaceTransparency")}
        customized={customization.surfaceTransparency !== undefined}
      />

      <ThemeSlider
        label={t("Dropdown opacity")}
        value={effectiveCustomization.dropdownOpacity}
        min={85}
        max={100}
        step={1}
        suffix="%"
        onChange={(value) => patchCustomization({ dropdownOpacity: value })}
        onClear={() => clearCustomization("dropdownOpacity")}
        customized={customization.dropdownOpacity !== undefined}
      />

      <ThemeSlider
        label={t("Glass blur")}
        value={effectiveCustomization.glassBlur}
        min={0}
        max={24}
        step={1}
        suffix="px"
        onChange={(value) => patchCustomization({ glassBlur: value })}
        onClear={() => clearCustomization("glassBlur")}
        customized={customization.glassBlur !== undefined}
      />

      <ThemeSlider
        label={t("Motion speed")}
        value={effectiveCustomization.motionSpeed}
        min={0}
        max={2}
        step={0.25}
        format={(value) => (value === 0 ? t("Off") : `${value}x`)}
        onChange={(value) => patchCustomization({ motionSpeed: value })}
        onClear={() => clearCustomization("motionSpeed")}
        customized={customization.motionSpeed !== undefined}
      />

      <ThemeSlider
        label={t("Wave intensity")}
        value={effectiveCustomization.waveIntensity}
        min={0}
        max={100}
        step={1}
        suffix="%"
        onChange={(value) => patchCustomization({ waveIntensity: value })}
        onClear={() => clearCustomization("waveIntensity")}
        customized={customization.waveIntensity !== undefined}
      />

      <ThemeSlider
        label={t("Wave speed")}
        value={effectiveCustomization.waveSpeed}
        min={0.25}
        max={3}
        step={0.25}
        format={(value) => `${value}x`}
        onChange={(value) => patchCustomization({ waveSpeed: value })}
        onClear={() => clearCustomization("waveSpeed")}
        customized={customization.waveSpeed !== undefined}
      />

      <ThemeSlider
        label={t("Wave width")}
        value={effectiveCustomization.waveWidth}
        min={12}
        max={60}
        step={1}
        suffix="%"
        onChange={(value) => patchCustomization({ waveWidth: value })}
        onClear={() => clearCustomization("waveWidth")}
        customized={customization.waveWidth !== undefined}
      />

      <Divider />

      <ThemeColorInput
        label={t("Wave color")}
        value={customization.waveColor ?? ""}
        onChange={(waveColor) => patchCustomization({ waveColor })}
        onClear={() => clearCustomization("waveColor")}
      />

      <ThemeColorInput
        label={t("Accent color")}
        value={customization.accentColor ?? ""}
        onChange={(accentColor) => patchCustomization({ accentColor })}
        onClear={() => clearCustomization("accentColor")}
      />

      <ThemeColorInput
        label={t("Content surface")}
        value={customization.contentColor ?? ""}
        onChange={(contentColor) => patchCustomization({ contentColor })}
        onClear={() => clearCustomization("contentColor")}
      />

      <ThemeColorInput
        label={t("Text color")}
        value={customization.textColor ?? ""}
        onChange={(textColor) => patchCustomization({ textColor })}
        onClear={() => clearCustomization("textColor")}
      />

      <Button variant="default" onClick={resetCustomization}>
        {t("Reset custom theme")}
      </Button>
    </Stack>
  );
}

type ThemeSwitchProps = {
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
};

function ThemeSwitch({
  label,
  description,
  checked,
  onChange,
}: ThemeSwitchProps) {
  return (
    <Switch
      label={label}
      description={description}
      checked={checked}
      onChange={(event) => onChange(event.currentTarget.checked)}
    />
  );
}

type ThemeSliderProps = {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  suffix?: string;
  customized: boolean;
  format?: (value: number) => string;
  onChange: (value: number) => void;
  onClear: () => void;
};

function ThemeSlider({
  label,
  value,
  min,
  max,
  step,
  suffix,
  customized,
  format,
  onChange,
  onClear,
}: ThemeSliderProps) {
  const { t } = useTranslation();
  const displayValue = format ? format(value) : `${value}${suffix ?? ""}`;

  return (
    <Stack gap={6}>
      <Group justify="space-between" wrap="nowrap">
        <Text size="sm" fw={500}>
          {label}
        </Text>
        <Group gap="xs" wrap="nowrap">
          <Text size="xs" c="dimmed">
            {displayValue}
          </Text>
          {customized && (
            <Button variant="subtle" size="compact-xs" onClick={onClear}>
              {t("Default")}
            </Button>
          )}
        </Group>
      </Group>
      <Slider
        value={value}
        min={min}
        max={max}
        step={step}
        label={(sliderValue) =>
          format ? format(sliderValue) : `${sliderValue}${suffix ?? ""}`
        }
        onChange={onChange}
      />
    </Stack>
  );
}

type ThemeColorInputProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onClear: () => void;
};

function ThemeColorInput({
  label,
  value,
  onChange,
  onClear,
}: ThemeColorInputProps) {
  const { t } = useTranslation();

  return (
    <Group align="flex-end" gap="xs" wrap="nowrap">
      <ColorInput
        style={{ flex: 1 }}
        label={label}
        value={value}
        placeholder={t("Theme default")}
        onChange={onChange}
        swatches={colorSwatches}
        format="hex"
      />
      <Button variant="default" onClick={onClear}>
        {t("Clear")}
      </Button>
    </Group>
  );
}
