import {
  Group,
  Text,
  useMantineColorScheme,
  Select,
  MantineColorScheme,
  Stack,
} from "@mantine/core";
import { useTranslation } from "react-i18next";
import { useVisualTheme } from "@/features/theme/use-visual-theme";
import { publishSharedColorScheme, VisualThemeId } from "@/features/theme/visual-theme";

export default function AccountTheme() {
  const { t } = useTranslation();

  return (
    <Group justify="space-between" wrap="nowrap" gap="xl">
      <div>
        <Text size="md">{t("Theme")}</Text>
        <Text size="sm" c="dimmed">
          {t("Choose your preferred color scheme and visual theme.")}
        </Text>
      </div>

      <ThemeSwitcher />
    </Group>
  );
}

function ThemeSwitcher() {
  const { t } = useTranslation();
  const { colorScheme, setColorScheme } = useMantineColorScheme();
  const { visualTheme, setVisualTheme, visualThemes } = useVisualTheme();

  const handleChange = (value: MantineColorScheme) => {
    setColorScheme(value);
    publishSharedColorScheme(value);
  };

  return (
    <Stack gap="xs" w={260}>
      <Select
        label={t("Color scheme")}
        data={[
          { value: "light", label: t("Light") },
          { value: "dark", label: t("Dark") },
          { value: "auto", label: t("System settings") },
        ]}
        value={colorScheme}
        onChange={(value) => handleChange(value as MantineColorScheme)}
        allowDeselect={false}
        checkIconPosition="right"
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
    </Stack>
  );
}
