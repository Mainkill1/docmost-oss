import React from "react";
import {
  Group,
  Center,
  Text,
  Badge,
  ActionIcon,
  Tooltip,
  getDefaultZIndex,
} from "@mantine/core";
import { Spotlight } from "@mantine/spotlight";
import { Link } from "react-router-dom";
import { IconFile, IconDownload, IconTable } from "@tabler/icons-react";
import { buildPageUrl, getPageTitle } from "@/features/page/page.utils";
import { buildBaseUrl } from "@/features/base/peripheral";
import { getPageIcon } from "@/lib";
import { timeAgo } from "@/lib/time";
import { CustomAvatar } from "@/components/ui/custom-avatar";
import {
  IAttachmentSearch,
  IPageSearch,
} from "@/features/search/types/search.types";
import DOMPurify from "dompurify";
import { useTranslation } from "react-i18next";

interface SearchResultItemProps {
  result: IPageSearch | IAttachmentSearch;
  isAttachmentResult: boolean;
  showSpace?: boolean;
}

export function SearchResultItem({
  result,
  isAttachmentResult,
  showSpace,
}: SearchResultItemProps) {
  const { t } = useTranslation();

  if (isAttachmentResult) {
    const attachmentResult = result as IAttachmentSearch;

    const handleDownload = (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const downloadUrl = `/api/files/${attachmentResult.id}/${attachmentResult.fileName}`;
      window.open(downloadUrl, "_blank", "noopener,noreferrer");
    };

    return (
      <Spotlight.Action
        component={Link}
        //@ts-ignore
        to={buildPageUrl(
          attachmentResult.space.slug,
          attachmentResult.page.slugId,
          attachmentResult.page.title,
        )}
        style={{ userSelect: "none" }}
      >
        <Group wrap="nowrap" w="100%">
          <Center>
            <IconFile size={16} />
          </Center>

          <div style={{ flex: 1 }}>
            <Text>{attachmentResult.fileName}</Text>
            <Text size="xs" opacity={0.6}>
              {attachmentResult.space.name} • {attachmentResult.page.title}
            </Text>

            {attachmentResult?.highlight && (
              <Text
                opacity={0.6}
                size="xs"
                dangerouslySetInnerHTML={{
                  __html: DOMPurify.sanitize(attachmentResult.highlight, {
                    ALLOWED_TAGS: ["mark", "em", "strong", "b"],
                    ALLOWED_ATTR: [],
                  }),
                }}
              />
            )}
          </div>

          <Tooltip
            label={t("Download attachment")}
            zIndex={getDefaultZIndex("max")}
            withArrow
          >
            <ActionIcon variant="subtle" color="gray" onClick={handleDownload}>
              <IconDownload size={18} />
            </ActionIcon>
          </Tooltip>
        </Group>
      </Spotlight.Action>
    );
  } else {
    const pageResult = result as IPageSearch;
    const isBase = pageResult.isBase;

    // Bases render through the dedicated /base/:pageId route (keyed by page id),
    // not the normal space/page slug route.
    const to = isBase
      ? buildBaseUrl(pageResult.id)
      : buildPageUrl(
          pageResult.space.slug,
          pageResult.slugId,
          pageResult.title,
        );

    // Last-editor is server-resolved with a creator fallback; guard anyway.
    const editor = pageResult.lastUpdatedBy ?? pageResult.creator;
    const creator = pageResult.creator;
    const metaTooltip = creator
      ? t("Created {{time}} by {{name}}", {
          time: timeAgo(pageResult.createdAt),
          name: creator.name,
        })
      : undefined;

    return (
      <Spotlight.Action
        component={Link}
        //@ts-ignore
        to={to}
        style={{ userSelect: "none" }}
      >
        <Group wrap="nowrap" w="100%">
          <Center>
            {isBase ? (
              <IconTable size={16} />
            ) : (
              getPageIcon(pageResult?.icon)
            )}
          </Center>

          <div style={{ flex: 1, minWidth: 0 }}>
            <Group gap={6} wrap="nowrap">
              <Text lineClamp={1}>
                {getPageTitle(pageResult.title, isBase, t)}
              </Text>
              {isBase && (
                <Badge variant="light" size="xs" color="gray">
                  {t("Base")}
                </Badge>
              )}
            </Group>

            {showSpace && pageResult.space && (
              <Badge variant="light" size="xs" color="gray">
                {pageResult.space.name}
              </Badge>
            )}

            {pageResult?.highlight && (
              <Text
                opacity={0.6}
                size="xs"
                dangerouslySetInnerHTML={{
                  __html: DOMPurify.sanitize(pageResult.highlight, {
                    ALLOWED_TAGS: ["mark", "em", "strong", "b"],
                    ALLOWED_ATTR: [],
                  }),
                }}
              />
            )}

            {editor && (
              <Tooltip
                label={metaTooltip}
                disabled={!metaTooltip}
                zIndex={getDefaultZIndex("max")}
                withArrow
                openDelay={300}
              >
                <Group gap={4} wrap="nowrap" mt={2}>
                  <CustomAvatar
                    name={editor.name}
                    avatarUrl={editor.avatarUrl ?? undefined}
                    size={14}
                  />
                  <Text size="xs" c="dimmed" lineClamp={1}>
                    {t("Updated {{time}} · {{name}}", {
                      time: timeAgo(pageResult.updatedAt),
                      name: editor.name,
                    })}
                  </Text>
                </Group>
              </Tooltip>
            )}
          </div>
        </Group>
      </Spotlight.Action>
    );
  }
}
