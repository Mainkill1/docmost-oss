import { Alert, Anchor, Text } from "@mantine/core";
import { IconInfoCircle } from "@tabler/icons-react";
import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { buildPageUrl } from "@/features/page/page.utils.ts";
import { IPageRestrictionAncestor } from "@/features/page-permission/types/page-permission.types.ts";

interface InheritedRestrictionBannerProps {
  ancestor: IPageRestrictionAncestor;
}

/**
 * Info banner shown when a page inherits a restriction from an ancestor. The
 * ancestor title links to that page; an untitled ancestor falls back to
 * "Untitled".
 */
export function InheritedRestrictionBanner({
  ancestor,
}: InheritedRestrictionBannerProps) {
  const { t } = useTranslation();
  const { spaceSlug } = useParams();

  const title = ancestor.title?.trim() || t("Untitled");
  const url = buildPageUrl(spaceSlug as string, ancestor.slugId, ancestor.title ?? "");

  return (
    <Alert
      variant="light"
      color="blue"
      icon={<IconInfoCircle size={18} />}
      p="sm"
    >
      <Text size="sm">
        {t("This page follows the access rule set on")}{" "}
        <Anchor component={Link} to={url} size="sm">
          {title}
        </Anchor>
      </Text>
    </Alert>
  );
}
