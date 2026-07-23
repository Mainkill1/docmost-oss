import React, { useCallback } from "react";
import {
  Button,
  Anchor,
  Popover,
  Breadcrumbs,
  ActionIcon,
  Text,
  Tooltip,
} from "@mantine/core";
import { IconCornerDownRightDouble, IconDots } from "@tabler/icons-react";
import { Link, useParams } from "react-router-dom";
import classes from "./breadcrumb.module.css";
import {
  buildPageUrl,
  getPageTitle,
  withCurrentEmbedParam,
} from "@/features/page/page.utils.ts";
import type { TFunction } from "i18next";
import { usePageBreadcrumbsQuery } from "@/features/page/queries/page-query.ts";
import { extractPageSlugId } from "@/lib";
import { useMediaQuery } from "@mantine/hooks";
import { useTranslation } from "react-i18next";
import { IPage } from "@/features/page/types/page.types";

type BreadcrumbPage = IPage;

function getTitle(node: BreadcrumbPage, t: TFunction) {
  const name = getPageTitle(node.title, node.isBase, t);
  if (node.icon) {
    return `${node.icon} ${name}`;
  }
  return name;
}

export default function Breadcrumb() {
  const { t } = useTranslation();
  const { pageSlug, spaceSlug } = useParams();
  const pageId = extractPageSlugId(pageSlug);
  const { data: breadcrumbs } = usePageBreadcrumbsQuery(pageId);
  const isMobile = useMediaQuery("(max-width: 48em)");
  const breadcrumbNodes = (breadcrumbs ?? []).filter(
    (page): page is BreadcrumbPage =>
      !!page?.id && !!page?.slugId && typeof page.title === "string",
  );

  const HiddenNodesTooltipContent = () =>
    breadcrumbNodes.slice(1, -1).map((node) => (
      <Button.Group orientation="vertical" key={node.id}>
        <Button
          justify="start"
          component={Link}
          to={withCurrentEmbedParam(buildPageUrl(spaceSlug, node.slugId, node.title))}
          variant="default"
          style={{ border: "none" }}
        >
          <Text fz={"sm"} className={classes.truncatedText}>
            {getTitle(node, t)}
          </Text>
        </Button>
      </Button.Group>
    ));

  const MobileHiddenNodesTooltipContent = () =>
    breadcrumbNodes.map((node) => (
      <Button.Group orientation="vertical" key={node.id}>
        <Button
          justify="start"
          component={Link}
          to={withCurrentEmbedParam(buildPageUrl(spaceSlug, node.slugId, node.title))}
          variant="default"
          style={{ border: "none" }}
        >
          <Text fz={"sm"} className={classes.truncatedText}>
            {getTitle(node, t)}
          </Text>
        </Button>
      </Button.Group>
    ));

  const renderAnchor = useCallback(
    (node: BreadcrumbPage, isCurrent = false) => (
      <Tooltip label={getPageTitle(node.title, node.isBase, t)} key={node.id}>
        <Anchor
          component={Link}
          to={withCurrentEmbedParam(buildPageUrl(spaceSlug, node.slugId, node.title))}
          underline="never"
          fz="sm"
          key={node.id}
          className={classes.truncatedText}
          aria-current={isCurrent ? "page" : undefined}
        >
          {getTitle(node, t)}
        </Anchor>
      </Tooltip>
    ),
    [spaceSlug, t],
  );

  const getBreadcrumbItems = () => {
    if (breadcrumbNodes.length === 0) return [];

    if (breadcrumbNodes.length > 3) {
      const firstNode = breadcrumbNodes[0];
      //const secondLastNode = breadcrumbNodes[breadcrumbNodes.length - 2];
      const lastNode = breadcrumbNodes[breadcrumbNodes.length - 1];

      return [
        renderAnchor(firstNode),
        <Popover
          width={250}
          position="bottom"
          withArrow
          shadow="xl"
          key="hidden-nodes"
        >
          <Popover.Target>
            <ActionIcon
              color="gray"
              variant="transparent"
              aria-label={t("Show hidden breadcrumbs")}
            >
              <IconDots size={20} stroke={2} />
            </ActionIcon>
          </Popover.Target>
          <Popover.Dropdown>
            <HiddenNodesTooltipContent />
          </Popover.Dropdown>
        </Popover>,
        //renderAnchor(secondLastNode),
        renderAnchor(lastNode, true),
      ];
    }

    return breadcrumbNodes.map((node, i) =>
      renderAnchor(node, i === breadcrumbNodes.length - 1),
    );
  };

  const getMobileBreadcrumbItems = () => {
    if (breadcrumbNodes.length === 0) return [];

    if (breadcrumbNodes.length > 0) {
      return [
        <Popover
          width={250}
          position="bottom"
          withArrow
          shadow="xl"
          key="mobile-hidden-nodes"
        >
          <Popover.Target>
            <Tooltip label={t("Breadcrumbs")}>
              <ActionIcon
                color="gray"
                variant="transparent"
                aria-label={t("Breadcrumbs")}
              >
                <IconCornerDownRightDouble size={20} stroke={2} />
              </ActionIcon>
            </Tooltip>
          </Popover.Target>
          <Popover.Dropdown>
            <MobileHiddenNodesTooltipContent />
          </Popover.Dropdown>
        </Popover>,
      ];
    }

    return breadcrumbNodes.map((node, i) =>
      renderAnchor(node, i === breadcrumbNodes.length - 1),
    );
  };

  return (
    <nav aria-label={t("Breadcrumb")} className={classes.breadcrumbDiv}>
      {breadcrumbNodes.length > 0 && (
        <Breadcrumbs className={classes.breadcrumbs}>
          {isMobile ? getMobileBreadcrumbItems() : getBreadcrumbItems()}
        </Breadcrumbs>
      )}
    </nav>
  );
}
