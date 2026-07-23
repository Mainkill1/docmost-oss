import { Group, Skeleton, Table, Text, VisuallyHidden } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { useDateFnsLocale } from "@/lib/date-locale.ts";
import NoTableResults from "@/components/common/no-table-results.tsx";
import Paginate from "@/components/common/paginate.tsx";
import { CustomAvatar } from "@/components/ui/custom-avatar.tsx";
import { AvatarIconType } from "@/features/attachments/types/attachment.types.ts";
import { usePaginateAndSearch } from "@/hooks/use-paginate-and-search.tsx";
import { useApiKeysQuery } from "@/features/api-key/queries/api-key-query.ts";
import { ApiKeyActionMenu } from "@/features/api-key/components/api-key-action-menu.tsx";
import { ApiKeyScopeBadges } from "@/features/api-key/components/api-key-scope-badges.tsx";
import {
  describeExpiry,
  describeLastUsed,
  ExpiryTone,
  formatKeyDate,
} from "@/features/api-key/utils/api-key.utils.ts";
import { IApiKey } from "@/features/api-key/types/api-key.types.ts";

const EXPIRY_TONE_COLOR: Record<ExpiryTone, string | undefined> = {
  neutral: undefined,
  warning: "orange",
  expired: "red",
  never: "dimmed",
};

interface ApiKeysTableProps {
  /**
   * When true, adds the "User" (creator) column for the workspace management
   * screen. NOTE: the current list endpoint returns only the caller's own
   * keys, so this is wired for the day a workspace-wide list endpoint exists.
   */
  showUserColumn?: boolean;
}

/**
 * The shared keys table used by both the account and (future) workspace
 * screens. Owns its own cursor pagination and query. Renders a loading
 * skeleton while fetching, an empty-state row when there are no keys, and hides
 * the pager unless at least one key exists.
 */
export function ApiKeysTable({ showUserColumn = false }: ApiKeysTableProps) {
  const { t } = useTranslation();
  const locale = useDateFnsLocale();
  const { cursor, goNext, goPrev } = usePaginateAndSearch();
  const { data, isLoading } = useApiKeysQuery({ cursor });

  const items = data?.items ?? [];
  const colSpan = showUserColumn ? 6 : 5;

  return (
    <>
      <Table.ScrollContainer minWidth={600}>
        <Table highlightOnHover verticalSpacing="sm">
          <Table.Thead>
            <Table.Tr>
              <Table.Th>{t("Name")}</Table.Th>
              {showUserColumn && <Table.Th>{t("User")}</Table.Th>}
              <Table.Th>{t("Last used")}</Table.Th>
              <Table.Th>{t("Expires")}</Table.Th>
              <Table.Th>{t("Created")}</Table.Th>
              <Table.Th w={60}>
                <VisuallyHidden>{t("Actions")}</VisuallyHidden>
              </Table.Th>
            </Table.Tr>
          </Table.Thead>

          <Table.Tbody>
            {isLoading ? (
              <ApiKeysTableSkeleton colSpan={colSpan} />
            ) : items.length > 0 ? (
              items.map((apiKey) => (
                <ApiKeyRow
                  key={apiKey.id}
                  apiKey={apiKey}
                  showUserColumn={showUserColumn}
                  locale={locale}
                />
              ))
            ) : (
              <NoTableResults
                colSpan={colSpan}
                text={t("You have no API keys yet.")}
              />
            )}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>

      {items.length > 0 && (
        <Paginate
          hasPrevPage={data?.meta?.hasPrevPage ?? false}
          hasNextPage={data?.meta?.hasNextPage ?? false}
          onNext={() => goNext(data?.meta?.nextCursor)}
          onPrev={goPrev}
        />
      )}
    </>
  );
}

interface ApiKeyRowProps {
  apiKey: IApiKey;
  showUserColumn: boolean;
  locale: ReturnType<typeof useDateFnsLocale>;
}

function ApiKeyRow({ apiKey, showUserColumn, locale }: ApiKeyRowProps) {
  const { t } = useTranslation();
  const expiry = describeExpiry(apiKey.expiresAt, t, locale);

  return (
    <Table.Tr>
      <Table.Td>
        <Text fz="sm" fw={500} lineClamp={1}>
          {apiKey.name}
        </Text>
        <ApiKeyScopeBadges scopes={apiKey.scopes} compact />
      </Table.Td>

      {showUserColumn && (
        <Table.Td>
          {apiKey.creator ? (
            <Group gap="xs" wrap="nowrap">
              <CustomAvatar
                size="sm"
                avatarUrl={apiKey.creator.avatarUrl}
                name={apiKey.creator.name}
                type={AvatarIconType.AVATAR}
              />
              <Text fz="sm" lineClamp={1}>
                {apiKey.creator.name}
              </Text>
            </Group>
          ) : (
            <Text fz="sm" c="dimmed">
              —
            </Text>
          )}
        </Table.Td>
      )}

      <Table.Td>
        <Text fz="sm" c="dimmed">
          {describeLastUsed(apiKey.lastUsedAt, t, locale)}
        </Text>
      </Table.Td>

      <Table.Td>
        <Text fz="sm" c={EXPIRY_TONE_COLOR[expiry.tone]}>
          {expiry.label}
        </Text>
      </Table.Td>

      <Table.Td>
        <Text fz="sm" c="dimmed">
          {formatKeyDate(apiKey.createdAt, locale)}
        </Text>
      </Table.Td>

      <Table.Td>
        <ApiKeyActionMenu apiKey={apiKey} />
      </Table.Td>
    </Table.Tr>
  );
}

function ApiKeysTableSkeleton({ colSpan }: { colSpan: number }) {
  return (
    <>
      {Array.from({ length: 3 }).map((_, rowIndex) => (
        <Table.Tr key={rowIndex}>
          {Array.from({ length: colSpan }).map((__, cellIndex) => (
            <Table.Td key={cellIndex}>
              <Skeleton height={12} radius="sm" />
            </Table.Td>
          ))}
        </Table.Tr>
      ))}
    </>
  );
}
