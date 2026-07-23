import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Anchor,
  Button,
  Center,
  Group,
  Skeleton,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { IconFileText, IconSearch } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { buildPageUrl } from "@/features/page/page.utils.ts";
import { useVerificationList } from "@/features/page-verification/queries/page-verification-query";
import { VerificationListItem } from "@/features/page-verification/types";
import { VerificationStatusBadge } from "@/features/page-verification/components/status-badge";
import { VerifierAvatars } from "@/features/page-verification/components/verifier-avatars";
import { TrustOverview } from "@/features/page-verification/components/trust-overview";
import { formatVerifiedUntil } from "@/features/page-verification/utils/list-format";

const PAGE_SIZE = 50;

/**
 * Workspace-settings "Verified pages" screen: a debounced title search over a
 * cursor-paginated table of tracked pages, topped with our Trust overview.
 * Space and type filters exist in the data model but are not surfaced here yet.
 */
export function VerifiedPagesList() {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const [debounced] = useDebouncedValue(search, 300);

  const {
    items,
    isLoading,
    isError,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useVerificationList({ query: debounced || undefined });

  return (
    <Stack gap="md">
      <Title order={3}>{t("Tracked pages")}</Title>

      <TrustOverview items={items} />

      <TextInput
        placeholder={t("Filter by page title")}
        leftSection={<IconSearch size={16} />}
        value={search}
        onChange={(e) => setSearch(e.currentTarget.value)}
      />

      <Table.ScrollContainer minWidth={640}>
        <Table verticalSpacing="sm" highlightOnHover>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>{t("Page")}</Table.Th>
              <Table.Th>{t("Verifiers")}</Table.Th>
              <Table.Th>{t("Trusted until")}</Table.Th>
              <Table.Th>{t("Status")}</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {isLoading ? (
              <SkeletonRows />
            ) : isError ? (
              <EmptyRow message={t("We couldn't load the tracked pages.")} />
            ) : items.length === 0 ? (
              <EmptyRow message={t("Nothing is being tracked yet.")} />
            ) : (
              items.map((item) => <PageRow key={item.id} item={item} />)
            )}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>

      {hasNextPage && (
        <Center>
          <Button
            variant="default"
            loading={isFetchingNextPage}
            onClick={() => fetchNextPage()}
          >
            {t("Show more")}
          </Button>
        </Center>
      )}
    </Stack>
  );
}

function PageRow({ item }: { item: VerificationListItem }) {
  const { t } = useTranslation();
  const url = buildPageUrl(
    item.spaceSlug,
    item.pageSlugId,
    item.pageTitle ?? undefined,
  );
  const title = item.pageTitle?.trim() ? item.pageTitle : t("Untitled");
  const status = item.status ?? "draft";

  return (
    <Table.Tr>
      <Table.Td>
        <Group gap="xs" wrap="nowrap">
          <Text component="span" fz="lg" lh={1}>
            {item.pageIcon || <IconFileText size={18} />}
          </Text>
          <div>
            <Anchor component={Link} to={url} size="sm" lineClamp={1}>
              {title}
            </Anchor>
            <Text size="xs" c="dimmed" lineClamp={1}>
              {item.spaceName}
            </Text>
          </div>
        </Group>
      </Table.Td>
      <Table.Td>
        <VerifierAvatars verifiers={item.verifiers} />
      </Table.Td>
      <Table.Td>
        <Text size="sm">{formatVerifiedUntil(item)}</Text>
      </Table.Td>
      <Table.Td>
        <VerificationStatusBadge status={status} palette="settings" />
      </Table.Td>
    </Table.Tr>
  );
}

function SkeletonRows() {
  return (
    <>
      {Array.from({ length: 6 }).map((_, i) => (
        <Table.Tr key={i}>
          {Array.from({ length: 4 }).map((__, j) => (
            <Table.Td key={j}>
              <Skeleton height={18} radius="sm" />
            </Table.Td>
          ))}
        </Table.Tr>
      ))}
    </>
  );
}

function EmptyRow({ message }: { message: string }) {
  return (
    <Table.Tr>
      <Table.Td colSpan={4}>
        <Center py="lg">
          <Text c="dimmed" size="sm">
            {message}
          </Text>
        </Center>
      </Table.Td>
    </Table.Tr>
  );
}
