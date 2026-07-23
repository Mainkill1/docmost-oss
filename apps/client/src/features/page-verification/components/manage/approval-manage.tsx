import { useState } from "react";
import {
  Button,
  Checkbox,
  Divider,
  Group,
  Stack,
  Text,
  Textarea,
} from "@mantine/core";
import { modals } from "@mantine/modals";
import { useTranslation } from "react-i18next";
import { timeAgo } from "@/lib/time.ts";
import {
  PageVerificationInfo,
  Verifier,
} from "@/features/page-verification/types";
import {
  useDeleteVerification,
  useMarkObsolete,
  useRejectApproval,
  useSubmitForApproval,
  useUpdateVerification,
  useVerifyPage,
} from "@/features/page-verification/queries/page-verification-query";
import { VerifierPicker } from "@/features/page-verification/components/verifier-picker";
import { DriftBanner } from "@/features/page-verification/components/drift-banner";

interface ApprovalManageProps {
  pageId: string;
  info: PageVerificationInfo;
  onClose: () => void;
  pageUpdatedAt?: string | Date | null;
}

const REJECTION_MAX = 500;

export function ApprovalManage({
  pageId,
  info,
  onClose,
  pageUpdatedAt,
}: ApprovalManageProps) {
  const { t } = useTranslation();
  const submitMutation = useSubmitForApproval();
  const verifyMutation = useVerifyPage();
  const rejectMutation = useRejectApproval();
  const obsoleteMutation = useMarkObsolete();
  const updateMutation = useUpdateVerification();
  const deleteMutation = useDeleteVerification();

  const { permissions } = info;
  const status = info.status;
  const isObsolete = status === "obsolete";

  const [verifiers, setVerifiers] = useState<Verifier[]>(info.verifiers ?? []);
  const [confirmed, setConfirmed] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [comment, setComment] = useState("");

  function handleVerifiersChange(next: Verifier[]) {
    setVerifiers(next);
    updateMutation.mutate({ pageId, verifierIds: next.map((v) => v.id) });
  }

  function handleReject() {
    rejectMutation.mutate(
      { pageId, comment: comment.trim() ? comment.trim() : undefined },
      {
        onSuccess: () => {
          setRejecting(false);
          setComment("");
          setConfirmed(false);
        },
      },
    );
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

  function handleMarkObsolete() {
    modals.openConfirmModal({
      title: t("Mark obsolete"),
      centered: true,
      children: (
        <Text size="sm">
          {t(
            "Marking a document obsolete is permanent. To bring it back you would turn off verification and configure it from scratch.",
          )}
        </Text>
      ),
      labels: { confirm: t("Mark obsolete"), cancel: t("Cancel") },
      confirmProps: { color: "red" },
      onConfirm: () => obsoleteMutation.mutate({ pageId }),
    });
  }

  return (
    <Stack gap="md">
      <DriftBanner info={info} pageUpdatedAt={pageUpdatedAt} />

      <ApprovalHeaderLine info={info} />

      <Divider />

      <VerifierPicker
        value={verifiers}
        onChange={handleVerifiersChange}
        editable={permissions.canManage && !isObsolete}
      />

      {status === "in_approval" && permissions.canVerify && (
        <>
          <Divider />
          {rejecting ? (
            <Stack gap="xs">
              <Textarea
                label={t("Reason for sending back (optional)")}
                placeholder={t("Say what still needs work")}
                value={comment}
                onChange={(e) => setComment(e.currentTarget.value)}
                maxLength={REJECTION_MAX}
                autosize
                minRows={2}
              />
              <Group justify="flex-end">
                <Button
                  variant="default"
                  onClick={() => {
                    setRejecting(false);
                    setComment("");
                  }}
                >
                  {t("Cancel")}
                </Button>
                <Button
                  color="red"
                  loading={rejectMutation.isPending}
                  onClick={handleReject}
                >
                  {t("Send back")}
                </Button>
              </Group>
            </Stack>
          ) : (
            <Checkbox
              checked={confirmed}
              onChange={(e) => setConfirmed(e.currentTarget.checked)}
              label={t("I have checked this page for accuracy")}
            />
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

        <Group>
          {status === "draft" && permissions.canSubmitForApproval && (
            <Button
              loading={submitMutation.isPending}
              onClick={() => submitMutation.mutate({ pageId })}
            >
              {t("Send for approval")}
            </Button>
          )}

          {status === "in_approval" && permissions.canVerify && !rejecting && (
            <>
              <Button variant="default" onClick={() => setRejecting(true)}>
                {t("Send back")}
              </Button>
              <Button
                disabled={!confirmed}
                loading={verifyMutation.isPending}
                onClick={() => verifyMutation.mutate({ pageId })}
              >
                {t("Approve")}
              </Button>
            </>
          )}

          {status === "approved" && (
            <>
              {permissions.canSubmitForApproval && (
                <Button
                  variant="default"
                  loading={submitMutation.isPending}
                  onClick={() => submitMutation.mutate({ pageId })}
                >
                  {t("Send for approval again")}
                </Button>
              )}
              {permissions.canMarkObsolete && (
                <Button color="red" variant="light" onClick={handleMarkObsolete}>
                  {t("Mark obsolete")}
                </Button>
              )}
            </>
          )}
        </Group>
      </Group>
    </Stack>
  );
}

function ApprovalHeaderLine({ info }: { info: PageVerificationInfo }) {
  const { t } = useTranslation();

  switch (info.status) {
    case "in_approval":
      return (
        <Text size="sm">
          {info.requestedBy && info.requestedAt
            ? t("Sent for approval by {{name}} {{time}}", {
                name: info.requestedBy.name,
                time: timeAgo(new Date(info.requestedAt)),
              })
            : t("Waiting on approval.")}
        </Text>
      );
    case "approved":
      return (
        <Text size="sm">
          {info.verifiedBy && info.verifiedAt
            ? t("Signed off by {{name}} {{time}}", {
                name: info.verifiedBy.name,
                time: timeAgo(new Date(info.verifiedAt)),
              })
            : t("Signed off.")}
        </Text>
      );
    case "obsolete":
      return (
        <Text size="sm" c="dimmed">
          {t("This document is now marked obsolete.")}
        </Text>
      );
    case "draft":
    default:
      if (info.rejectedBy && info.rejectedAt) {
        return (
          <Stack gap={4}>
            <Text size="sm">
              {t("Sent back by {{name}} {{time}}", {
                name: info.rejectedBy.name,
                time: timeAgo(new Date(info.rejectedAt)),
              })}
            </Text>
            {info.rejectionComment && (
              <Text size="sm" fs="italic" c="dimmed">
                {info.rejectionComment}
              </Text>
            )}
          </Stack>
        );
      }
      return (
        <Text size="sm" c="dimmed">
          {t("No one has requested approval yet.")}
        </Text>
      );
  }
}
