import { ReactNode, useMemo, useState } from "react";
import { useAtomValue } from "jotai";
import {
  Anchor,
  Button,
  Card,
  Checkbox,
  Divider,
  Group,
  List,
  Stack,
  Text,
} from "@mantine/core";
import {
  IconArrowLeft,
  IconClipboardCheck,
  IconRefresh,
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { userAtom } from "@/features/user/atoms/current-user-atom";
import {
  CreateVerificationPayload,
  ExpirationDraft,
  Verifier,
  VerificationType,
} from "@/features/page-verification/types";
import {
  DEFAULT_DRAFT,
  draftToPayload,
  isExpirationDraftValid,
} from "@/features/page-verification/utils/expiration";
import { VerifierPicker } from "@/features/page-verification/components/verifier-picker";
import { ExpirationControl } from "@/features/page-verification/components/expiration-control";
import { useCreateVerification } from "@/features/page-verification/queries/page-verification-query";

interface VerificationSetupProps {
  pageId: string;
  onClose: () => void;
}

type SetupStep = "chooser" | "configure";

export function VerificationSetup({ pageId, onClose }: VerificationSetupProps) {
  const { t } = useTranslation();
  const currentUser = useAtomValue(userAtom);
  const createMutation = useCreateVerification();

  const [step, setStep] = useState<SetupStep>("chooser");
  const [type, setType] = useState<VerificationType>("expiring");

  // Pre-seed the verifier list with the current user.
  const initialVerifiers = useMemo<Verifier[]>(
    () =>
      currentUser
        ? [
            {
              id: currentUser.id,
              name: currentUser.name || currentUser.email,
              email: currentUser.email,
              avatarUrl: currentUser.avatarUrl,
            },
          ]
        : [],
    [currentUser],
  );

  const [verifiers, setVerifiers] = useState<Verifier[]>(initialVerifiers);
  const [draft, setDraft] = useState<ExpirationDraft>(DEFAULT_DRAFT);
  const [confirmed, setConfirmed] = useState(false);

  function choose(nextType: VerificationType) {
    setType(nextType);
    setStep("configure");
  }

  const isRecurring = type === "expiring";
  const canSubmit =
    verifiers.length >= 1 &&
    (isRecurring ? confirmed && isExpirationDraftValid(draft) : true);

  function handleSubmit() {
    const payload: CreateVerificationPayload = {
      pageId,
      type,
      verifierIds: verifiers.map((v) => v.id),
      ...(isRecurring ? draftToPayload(draft) : {}),
    };
    createMutation.mutate(payload, {
      onSuccess: () => {
        // Recurring closes the modal; approval stays open and the modal shell
        // re-renders into the Manage (Draft) flow once info refetches.
        if (isRecurring) onClose();
      },
    });
  }

  if (step === "chooser") {
    return (
      <Stack gap="md">
        <Text size="sm" c="dimmed">
          {t("Pick how this page should stay trustworthy.")}
        </Text>

        <WorkflowCard
          icon={<IconRefresh size={22} />}
          title={t("Scheduled re-checks")}
          description={t(
            "Chosen reviewers re-confirm on a set cadence that the page is still correct.",
          )}
          bullets={[
            t("Re-check on an interval, by a set date, or never"),
            t("A countdown shows when the next check is due"),
          ]}
          bestFor={t("Great for runbooks, FAQs, and docs that keep changing.")}
          onClick={() => choose("expiring")}
        />

        <WorkflowCard
          icon={<IconClipboardCheck size={22} />}
          title={t("Sign-off process")}
          description={t(
            "The page advances Draft → In review → Approved → Obsolete with designated approvers.",
          )}
          bullets={[
            t("A formal document lifecycle with approvals"),
            t("Rejecting with a note returns it to Draft"),
          ]}
          bestFor={t("Great for SOPs and controlled documents.")}
          onClick={() => choose("qms")}
        />
      </Stack>
    );
  }

  return (
    <Stack gap="md">
      <Group>
        <Button
          variant="subtle"
          size="compact-sm"
          leftSection={<IconArrowLeft size={16} />}
          onClick={() => setStep("chooser")}
        >
          {t("Back")}
        </Button>
      </Group>

      <VerifierPicker value={verifiers} onChange={setVerifiers} />

      {isRecurring && (
        <>
          <Divider />
          <ExpirationControl value={draft} onChange={setDraft} />
          <Checkbox
            checked={confirmed}
            onChange={(e) => setConfirmed(e.currentTarget.checked)}
            label={t("I have checked this page for accuracy")}
          />
        </>
      )}

      <Group justify="flex-end">
        <Button variant="default" onClick={onClose}>
          {t("Cancel")}
        </Button>
        <Button
          onClick={handleSubmit}
          disabled={!canSubmit}
          loading={createMutation.isPending}
        >
          {isRecurring ? t("Verify") : t("Create")}
        </Button>
      </Group>
    </Stack>
  );
}

interface WorkflowCardProps {
  icon: ReactNode;
  title: string;
  description: string;
  bullets: string[];
  bestFor: string;
  onClick: () => void;
}

function WorkflowCard({
  icon,
  title,
  description,
  bullets,
  bestFor,
  onClick,
}: WorkflowCardProps) {
  return (
    <Card
      withBorder
      padding="md"
      radius="md"
      onClick={onClick}
      style={{ cursor: "pointer" }}
    >
      <Group gap="sm" mb="xs">
        {icon}
        <Text fw={600}>{title}</Text>
      </Group>
      <Text size="sm" c="dimmed" mb="xs">
        {description}
      </Text>
      <List size="sm" spacing={2} mb="xs">
        {bullets.map((b) => (
          <List.Item key={b}>{b}</List.Item>
        ))}
      </List>
      <Anchor component="span" size="xs">
        {bestFor}
      </Anchor>
    </Card>
  );
}
