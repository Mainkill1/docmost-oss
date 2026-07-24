import { Box, Group, Menu, SimpleGrid, Text, UnstyledButton } from "@mantine/core";
import { useMantineColorScheme } from "@mantine/core";
import {
  IconCheck,
  IconDeviceDesktop,
  IconMoon,
  IconPalette,
  IconSun,
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { useVisualTheme } from "@/features/theme/use-visual-theme.ts";
import {
  publishSharedColorScheme,
  VisualThemeId,
} from "@/features/theme/visual-theme.ts";
import useToggleAside from "@/hooks/use-toggle-aside.tsx";
import classes from "./theme-menu.module.css";

// Representative two-colour previews per visual theme, mirroring Plane's
// per-theme swatch colours (the shared visual-theme registry drops them, so the
// menu keeps its own curated gradients). Cosmetic only — selection is driven by
// the theme id, not these values.
const THEME_SWATCHES: Record<VisualThemeId, [string, string]> = {
  default: ["#4dabf7", "#1971c2"],
  "paper-slate": ["#94a3b8", "#334155"],
  "mint-grid": ["#34d399", "#065f46"],
  "harbor-blue": ["#38bdf8", "#0c4a6e"],
  "clay-rose": ["#fb7185", "#9f1239"],
  "graphite-amber": ["#f59e0b", "#292524"],
  aurora: ["#2dd4bf", "#a855f7"],
  "neon-circuit": ["#22d3ee", "#4f46e5"],
  "solar-flare": ["#fb923c", "#b45309"],
  prism: ["#c084fc", "#6366f1"],
  terminal: ["#22c55e", "#052b14"],
  "neon-rave": ["#ec4899", "#06b6d4"],
  // Hidden easter-egg theme: golden deep-fried breading over a toasted crust.
  "8520": ["#f6ad30", "#8a4b1a"],
};

type ColorSchemeMode = "light" | "dark" | "auto";

/**
 * Docmost port of Plane's SharedThemeMenu: a quick appearance picker for the
 * top-right user menu. Combines the light/dark/system colour scheme with the
 * shared visual-theme swatch grid, plus a link into the full customization aside.
 * Rendered inside a Mantine Menu dropdown; the controls are plain buttons so
 * picking a theme does not close the menu.
 */
export function ThemeMenu() {
  const { t } = useTranslation();
  const { colorScheme, setColorScheme } = useMantineColorScheme();
  const { visualTheme, setVisualTheme, visualThemes } = useVisualTheme();
  const toggleAside = useToggleAside();

  const changeColorScheme = (mode: ColorSchemeMode) => {
    setColorScheme(mode);
    publishSharedColorScheme(mode);
  };

  const modes: { value: ColorSchemeMode; label: string; icon: typeof IconSun }[] =
    [
      { value: "light", label: t("Light"), icon: IconSun },
      { value: "dark", label: t("Dark"), icon: IconMoon },
      { value: "auto", label: t("System"), icon: IconDeviceDesktop },
    ];

  return (
    <Box w={248}>
      <Menu.Label>{t("Color scheme")}</Menu.Label>
      <Group gap={6} px="xs" grow wrap="nowrap">
        {modes.map((mode) => (
          <UnstyledButton
            key={mode.value}
            className={classes.modeButton}
            data-active={colorScheme === mode.value || undefined}
            onClick={() => changeColorScheme(mode.value)}
            aria-pressed={colorScheme === mode.value}
          >
            <mode.icon size={16} />
            <Text size="xs" mt={2}>
              {mode.label}
            </Text>
          </UnstyledButton>
        ))}
      </Group>

      <Menu.Label>{t("Visual theme")}</Menu.Label>
      <Box px="xs">
        <SimpleGrid cols={2} spacing={6} verticalSpacing={6}>
          {visualThemes.map((theme) => {
            const [from, to] = THEME_SWATCHES[theme.id] ?? ["#ced4da", "#868e96"];
            const active = visualTheme === theme.id;
            return (
              <UnstyledButton
                key={theme.id}
                className={classes.swatchButton}
                data-active={active || undefined}
                onClick={() => setVisualTheme(theme.id)}
                aria-pressed={active}
                aria-label={theme.label}
              >
                <span
                  className={classes.swatch}
                  style={{
                    backgroundImage: `linear-gradient(135deg, ${from}, ${to})`,
                  }}
                >
                  {active && (
                    <IconCheck size={12} stroke={3} className={classes.swatchCheck} />
                  )}
                </span>
                <Text size="xs" lineClamp={1} className={classes.swatchLabel}>
                  {theme.label}
                </Text>
              </UnstyledButton>
            );
          })}
        </SimpleGrid>
      </Box>

      <Menu.Divider />
      <Menu.Item
        leftSection={<IconPalette size={16} />}
        onClick={() => toggleAside("themes")}
      >
        {t("Customize themes")}
      </Menu.Item>
    </Box>
  );
}
