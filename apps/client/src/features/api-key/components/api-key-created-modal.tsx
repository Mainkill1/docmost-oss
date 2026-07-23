import {
  ActionIcon,
  Alert,
  Button,
  Group,
  Modal,
  Stack,
  Text,
  TextInput,
  Tooltip,
} from "@mantine/core";
import { IconAlertTriangle, IconCheck, IconCopy } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { CopyButton } from "@/components/common/copy-button.tsx";
import { IApiKey } from "@/features/api-key/types/api-key.types.ts";

interface ApiKeyCreatedModalProps {
  opened: boolean;
  apiKey: IApiKey | null;
  onClose: () => void;
}

/**
 * The one-and-only place the raw token is ever shown. It appears immediately
 * after a successful create, warns that the value cannot be retrieved again,
 * offers copy-to-clipboard, and a single acknowledgement action. The token is
 * held only in this component's props and vanishes once dismissed.
 */
export function ApiKeyCreatedModal({
  opened,
  apiKey,
  onClose,
}: ApiKeyCreatedModalProps) {
  const { t } = useTranslation();
  const token = apiKey?.token ?? "";

  return (
    <Modal
      opened={opened && !!apiKey}
      onClose={onClose}
      title={t("API key created")}
      closeButtonProps={{ "aria-label": t("Close") }}
      closeOnClickOutside={false}
    >
      <Stack>
        <Alert
          color="yellow"
          variant="light"
          icon={<IconAlertTriangle size={18} />}
        >
          {t(
            "Copy this key now. For your security it will never be shown again after you close this dialog.",
          )}
        </Alert>

        <TextInput
          readOnly
          value={token}
          aria-label={t("API key")}
          onFocus={(e) => e.currentTarget.select()}
          rightSection={
            <CopyButton value={token}>
              {({ copied, copy }) => (
                <Tooltip
                  label={copied ? t("Copied") : t("Copy")}
                  withArrow
                  position="left"
                >
                  <ActionIcon
                    variant="subtle"
                    color={copied ? "teal" : "gray"}
                    onClick={copy}
                    aria-label={t("Copy API key")}
                  >
                    {copied ? (
                      <IconCheck size={16} />
                    ) : (
                      <IconCopy size={16} />
                    )}
                  </ActionIcon>
                </Tooltip>
              )}
            </CopyButton>
          }
        />

        <Text size="xs" c="dimmed">
          {t("Store it in a secret manager — treat it like a password.")}
        </Text>

        <Group justify="flex-end">
          <Button onClick={onClose}>{t("I've copied my key")}</Button>
        </Group>
      </Stack>
    </Modal>
  );
}
