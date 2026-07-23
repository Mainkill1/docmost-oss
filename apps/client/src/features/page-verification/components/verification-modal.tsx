import { Center, Group, Loader, Modal, Text } from "@mantine/core";
import { IconShieldCheck, IconShieldOff } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { useVerificationInfo } from "@/features/page-verification/queries/page-verification-query";
import { VerificationSetup } from "@/features/page-verification/components/setup/verification-setup";
import { RecurringManage } from "@/features/page-verification/components/manage/recurring-manage";
import { ApprovalManage } from "@/features/page-verification/components/manage/approval-manage";

interface VerificationModalProps {
  pageId: string;
  opened: boolean;
  onClose: () => void;
  pageUpdatedAt?: string | Date | null;
}

/**
 * The single verification modal. Its title/icon reflect state; the body shows
 * the Setup flow when there is no record and the Manage flow otherwise.
 */
export function VerificationModal({
  pageId,
  opened,
  onClose,
  pageUpdatedAt,
}: VerificationModalProps) {
  const { t } = useTranslation();
  const { data: info, isLoading } = useVerificationInfo(pageId, opened);

  const status = info?.status ?? "none";
  const isSetup = status === "none";
  const tint =
    status === "verified" || status === "approved"
      ? "blue"
      : status === "expired"
        ? "red"
        : "gray";

  const title = isSetup
    ? t("Configure verification")
    : t("Verification");

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      size="lg"
      title={
        <Group gap="xs">
          {status === "expired" ? (
            <IconShieldOff size={20} color={`var(--mantine-color-${tint}-6)`} />
          ) : (
            <IconShieldCheck size={20} color={`var(--mantine-color-${tint}-6)`} />
          )}
          <Text fw={600}>{title}</Text>
        </Group>
      }
    >
      {isLoading || !info ? (
        <Center py="xl">
          <Loader size="sm" />
        </Center>
      ) : isSetup ? (
        <VerificationSetup pageId={pageId} onClose={onClose} />
      ) : info.type === "qms" ? (
        <ApprovalManage
          pageId={pageId}
          info={info}
          onClose={onClose}
          pageUpdatedAt={pageUpdatedAt}
        />
      ) : (
        <RecurringManage
          pageId={pageId}
          info={info}
          onClose={onClose}
          pageUpdatedAt={pageUpdatedAt}
        />
      )}
    </Modal>
  );
}
