import { useMemo, useState } from "react";
import {
  Button,
  Checkbox,
  Divider,
  Group,
  Stack,
  Text,
} from "@mantine/core";
import { modals } from "@mantine/modals";
import { useTranslation } from "react-i18next";
import { timeAgo } from "@/lib/time.ts";
import {
  ExpirationDraft,
  PageVerificationInfo,
  Verifier,
} from "@/features/page-verification/types";
import {
  draftFromInfo,
  draftsEqual,
  draftToPayload,
  isExpirationDraftValid,
  isFixedDatePassed,
} from "@/features/page-verification/utils/expiration";
import { formatShortDate } from "@/features/page-verification/utils/list-format";
import {
  useDeleteVerification,
  useUpdateVerification,
  useVerifyPage,
} from "@/features/page-verification/queries/page-verification-query";
import { VerifierPicker } from "@/features/page-verification/components/verifier-picker";
import { ExpirationControl } from "@/features/page-verification/components/expiration-control";
import { DriftBanner } from "@/features/page-verification/components/drift-banner";
import { FreshnessMeter } from "@/features/page-verification/components/freshness-meter";

interface RecurringManageProps {
  pageId: string;
  info: PageVerificationInfo;
  onClose: () => void;
  pageUpdatedAt?: string | Date | null;
}

export function RecurringManage({
  pageId,
  info,
  onClose,
  pageUpdatedAt,
}: RecurringManageProps) {
  const { t } = useTranslation();
  const updateMutation = useUpdateVerification();
  const verifyMutation = useVerifyPage();
  const deleteMutation = useDeleteVerification();

  const { permissions } = info;
  const isExpired = info.status === "expired";
  const fixedPassed = isFixedDatePassed(info);

  const [verifiers, setVerifiers] = useState<Verifier[]>(info.verifiers ?? []);
  const savedDraft = useMemo(() => draftFromInfo(info), [info]);
  const [draft, setDraft] = useState<ExpirationDraft>(savedDraft);
  const [confirmed, setConfirmed] = useState(false);

  // Base date for the "next due" preview: the last verified time.
  const baseDate = info.verifiedAt ? new Date(info.verifiedAt) : new Date();

  const scheduleChanged = !draftsEqual(draft, savedDraft);
  const canSaveSchedule = scheduleChanged && isExpirationDraftValid(draft);

  function handleVerifiersChange(next: Verifier[]) {
    setVerifiers(next);
    // Verifier edits persist immediately (no explicit save).
    updateMutation.mutate({ pageId, verifierIds: next.map((v) => v.id) });
  }

  function handleSaveSchedule() {
    updateMutation.mutate({ pageId, ...draftToPayload(draft) });
  }

  function handleVerify() {
    verifyMutation.mutate({ pageId }, { onSuccess: () => setConfirmed(false) });
  }

  function handleRemove() {
    modals.openConfirmModal({
      title: t("Turn off verification"),
      centered: true,
      children: (
        <Text size="sm">
          {t("Turn off verification for this page? Its schedule and verifiers will be cleared.")}
        </Text>
      ),
      labels: { confirm: t("Turn off"), cancel: t("Cancel") },
      confirmProps: { color: "red" },
      onConfirm: () =>
        deleteMutation.mutate({ pageId }, { onSuccess: onClose }),
    });
  }

  const verifiedByName = info.verifiedBy?.name;

  return (
    <Stack gap="md">
      <DriftBanner info={info} pageUpdatedAt={pageUpdatedAt} />

      <Text size="sm" c="dimmed">
        {t(
          "Verifiers keep this page reliable by re-confirming it each cycle.",
        )}
      </Text>

      {verifiedByName && info.verifiedAt && (
        <Text size="sm">
          {isExpired
            ? t("Last confirmed by {{name}} {{time}} — now lapsed", {
                name: verifiedByName,
                time: timeAgo(new Date(info.verifiedAt)),
              })
            : t("Confirmed by {{name}} {{time}}", {
                name: verifiedByName,
                time: timeAgo(new Date(info.verifiedAt)),
              })}
          {info.expiresAt && (
            <>
              {" · "}
              {isExpired
                ? t("Lapsed {{date}}", {
                    date: formatShortDate(info.expiresAt),
                  })
                : t("Due {{date}}", {
                    date: formatShortDate(info.expiresAt),
                  })}
            </>
          )}
        </Text>
      )}

      <FreshnessMeter info={info} />

      <Divider />

      <VerifierPicker
        value={verifiers}
        onChange={handleVerifiersChange}
        editable={permissions.canManage}
      />

      {permissions.canManage && (
        <>
          <Divider />
          <ExpirationControl
            value={draft}
            onChange={setDraft}
            baseDate={baseDate}
          />
          {canSaveSchedule && (
            <Group justify="flex-end">
              <Button
                size="compact-sm"
                variant="light"
                onClick={handleSaveSchedule}
                loading={updateMutation.isPending}
              >
                {t("Save")}
              </Button>
            </Group>
          )}
        </>
      )}

      {permissions.canVerify && (
        <>
          <Divider />
          <Checkbox
            checked={confirmed}
            onChange={(e) => setConfirmed(e.currentTarget.checked)}
            label={t("I have checked this page for accuracy")}
          />
          {fixedPassed && (
            <Text size="xs" c="red">
              {t("The set expiry date is already in the past.")}
            </Text>
          )}
        </>
      )}

      <Divider />

      <Group justify="space-between">
        {permissions.canManage ? (
          <Button variant="subtle" color="red" onClick={handleRemove}>
            {t("Turn off verification")}
          </Button>
        ) : (
          <span />
        )}
        {permissions.canVerify && (
          <Button
            color={isExpired ? "red" : undefined}
            disabled={!confirmed || fixedPassed}
            loading={verifyMutation.isPending}
            onClick={handleVerify}
          >
            {t("Verify")}
          </Button>
        )}
      </Group>
    </Stack>
  );
}
