import { Alert, Button, Container, Stack, Text, Title } from "@mantine/core";
import { IconInfoCircle } from "@tabler/icons-react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";

type LocalUnavailableProps = {
  feature?: string;
};

export default function LocalUnavailable({ feature = "This feature" }: LocalUnavailableProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <Container size={680} py="xl">
      <Stack gap="md">
        <Title order={2}>{t("Not implemented locally")}</Title>
        <Alert icon={<IconInfoCircle />} color="gray" variant="light">
          <Text size="sm">
            {t(
              "{{feature}} is not available in this local build because its backend service has not been implemented locally yet.",
              { feature },
            )}
          </Text>
        </Alert>
        <Text size="sm" c="dimmed">
          {t(
            "No license key or cloud subscription is required for local features. This page is a marker for future local implementation work.",
          )}
        </Text>
        <Button variant="light" onClick={() => navigate("/home")}>
          {t("Go home")}
        </Button>
      </Stack>
    </Container>
  );
}
