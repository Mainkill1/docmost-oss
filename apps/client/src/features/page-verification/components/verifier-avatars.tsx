import { Avatar, Group, Text, Tooltip } from "@mantine/core";
import { CustomAvatar } from "@/components/ui/custom-avatar.tsx";
import { VerificationUserRef } from "@/features/page-verification/types";

interface VerifierAvatarsProps {
  verifiers: VerificationUserRef[];
  max?: number;
}

/**
 * Tracked-pages "Verifiers" cell: a single name+avatar for one verifier, an
 * overlapping avatar group with a "+N" overflow (tooltip lists the rest) for
 * several, and an em-dash for none.
 */
export function VerifierAvatars({ verifiers, max = 5 }: VerifierAvatarsProps) {
  if (!verifiers || verifiers.length === 0) {
    return <Text c="dimmed">—</Text>;
  }

  if (verifiers.length === 1) {
    const v = verifiers[0];
    return (
      <Group gap="xs" wrap="nowrap">
        <CustomAvatar avatarUrl={v.avatarUrl} name={v.name} size={24} />
        <Text size="sm" lineClamp={1}>
          {v.name}
        </Text>
      </Group>
    );
  }

  const shown = verifiers.slice(0, max);
  const overflow = verifiers.slice(max);

  return (
    <Tooltip.Group openDelay={200}>
      <Avatar.Group spacing="sm">
        {shown.map((v) => (
          <Tooltip key={v.id} label={v.name} withArrow>
            <span>
              <CustomAvatar avatarUrl={v.avatarUrl} name={v.name} size={24} />
            </span>
          </Tooltip>
        ))}
        {overflow.length > 0 && (
          <Tooltip
            withArrow
            label={overflow.map((v) => v.name).join(", ")}
          >
            <Avatar size={24} radius="xl">
              +{overflow.length}
            </Avatar>
          </Tooltip>
        )}
      </Avatar.Group>
    </Tooltip.Group>
  );
}
