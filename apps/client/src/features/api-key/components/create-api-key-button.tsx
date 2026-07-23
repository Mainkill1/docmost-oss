import { useState } from "react";
import { Button, Divider, Modal } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { IconPlus } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { CreateApiKeyForm } from "@/features/api-key/components/create-api-key-form.tsx";
import { ApiKeyCreatedModal } from "@/features/api-key/components/api-key-created-modal.tsx";
import { IApiKey } from "@/features/api-key/types/api-key.types.ts";

/**
 * The top-right "Create API Key" action. Owns the two-step flow: the create
 * modal, then — on success — the token-once confirmation modal, holding the
 * freshly minted key (with its raw token) only in local state between the two.
 */
export function CreateApiKeyButton() {
  const { t } = useTranslation();
  const [formOpened, form] = useDisclosure(false);
  const [createdOpened, created] = useDisclosure(false);
  const [createdKey, setCreatedKey] = useState<IApiKey | null>(null);

  const handleSuccess = (key: IApiKey) => {
    form.close();
    setCreatedKey(key);
    created.open();
  };

  const handleCreatedClose = () => {
    created.close();
    // Drop the raw token as soon as the confirmation is dismissed.
    setCreatedKey(null);
  };

  return (
    <>
      <Button leftSection={<IconPlus size={16} />} onClick={form.open}>
        {t("Create API Key")}
      </Button>

      <Modal
        opened={formOpened}
        onClose={form.close}
        title={t("Create API Key")}
        closeButtonProps={{ "aria-label": t("Close") }}
      >
        <Divider size="xs" mb="md" />
        <CreateApiKeyForm onSuccess={handleSuccess} onCancel={form.close} />
      </Modal>

      <ApiKeyCreatedModal
        opened={createdOpened}
        apiKey={createdKey}
        onClose={handleCreatedClose}
      />
    </>
  );
}
