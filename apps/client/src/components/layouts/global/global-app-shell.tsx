import { AppShell, Container } from "@mantine/core";
import React, { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import SettingsSidebar from "@/components/settings/settings-sidebar.tsx";
import { useAtom } from "jotai";
import {
  asideStateAtom,
  desktopSidebarAtom,
  mobileSidebarAtom,
  sidebarWidthAtom,
} from "@/components/layouts/global/hooks/atoms/sidebar-atom.ts";
import { SpaceSidebar } from "@/features/space/components/sidebar/space-sidebar.tsx";
import { AppHeader } from "@/components/layouts/global/app-header.tsx";
import Aside from "@/components/layouts/global/aside.tsx";
import classes from "./app-shell.module.css";
import { useTrialEndAction } from "@/hooks/use-trial-end-action";
import { useToggleSidebar } from "@/components/layouts/global/hooks/hooks/use-toggle-sidebar.ts";
import GlobalSidebar from "@/components/layouts/global/global-sidebar.tsx";
import { ASIDE_PANEL_ID } from "@/hooks/use-toggle-aside.tsx";
import { MAIN_CONTENT_ID, SkipToMain } from "@/components/ui/skip-to-main.tsx";
import { useEmbedMode } from "@/features/embed/hooks/use-embed-mode";

export default function GlobalAppShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  useTrialEndAction();
  const [mobileOpened] = useAtom(mobileSidebarAtom);
  const toggleMobile = useToggleSidebar(mobileSidebarAtom);
  const [desktopOpened] = useAtom(desktopSidebarAtom);
  const [{ isAsideOpen, tab: asideTab }] = useAtom(asideStateAtom);
  const [sidebarWidth, setSidebarWidth] = useAtom(sidebarWidthAtom);
  const [isResizing, setIsResizing] = useState(false);
  const sidebarRef = useRef(null);

  const startResizing = React.useCallback((mouseDownEvent) => {
    mouseDownEvent.preventDefault();
    setIsResizing(true);
  }, []);

  const stopResizing = React.useCallback(() => {
    setIsResizing(false);
  }, []);

  const resize = React.useCallback(
    (mouseMoveEvent) => {
      if (isResizing) {
        const newWidth =
          mouseMoveEvent.clientX -
          sidebarRef.current.getBoundingClientRect().left;
        if (newWidth < 220) {
          setSidebarWidth(220);
          return;
        }
        if (newWidth > 600) {
          setSidebarWidth(600);
          return;
        }
        setSidebarWidth(newWidth);
      }
    },
    [isResizing],
  );

  useEffect(() => {
    //https://codesandbox.io/p/sandbox/kz9de
    window.addEventListener("mousemove", resize);
    window.addEventListener("mouseup", stopResizing);
    return () => {
      window.removeEventListener("mousemove", resize);
      window.removeEventListener("mouseup", stopResizing);
    };
  }, [resize, stopResizing]);

  const location = useLocation();
  const { isPlaneEmbed } = useEmbedMode();
  const isSettingsRoute = location.pathname.startsWith("/settings");
  // A base (`/base/:pageId`) is a page inside a space; it must show the SAME
  // space sidebar (page tree) as a normal page, not the global/home sidebar.
  const isBaseRoute = location.pathname.startsWith("/base/");
  const isSpaceRoute = location.pathname.startsWith("/s/") || isBaseRoute;
  const isAiRoute = location.pathname.startsWith("/ai");
  const isPageRoute = location.pathname.includes("/p/");
  const isThemeAside = asideTab === "themes";
  const showAside = isPageRoute || isThemeAside;
  const showGlobalSidebar = !isSpaceRoute && !isSettingsRoute && !isAiRoute;
  const showNavbar = !isPlaneEmbed;

  return (
    <>
      {!isPlaneEmbed && <SkipToMain />}
      <AppShell
        header={{ height: isPlaneEmbed ? 0 : 45 }}
        navbar={
          showNavbar
            ? {
                width: isSpaceRoute ? sidebarWidth : 300,
                breakpoint: "sm",
                collapsed: {
                  mobile: !mobileOpened,
                  desktop: !desktopOpened,
                },
              }
            : undefined
        }
        aside={
          showAside && {
            width: 350,
            breakpoint: "sm",
            collapsed: { mobile: !isAsideOpen, desktop: !isAsideOpen },
          }
        }
        padding={isPlaneEmbed ? 0 : "md"}
      >
        {!isPlaneEmbed && (
          <AppShell.Header px="md" className={classes.header}>
            <AppHeader />
          </AppShell.Header>
        )}
        {showNavbar && (
          <AppShell.Navbar
            className={classes.navbar}
            withBorder={false}
            ref={sidebarRef}
            aria-label={
              isSpaceRoute
                ? t("Space navigation")
                : isSettingsRoute
                  ? t("Settings navigation")
                  : isAiRoute
                    ? t("AI navigation")
                    : t("Main navigation")
            }
          >
            {isSpaceRoute && (
              <div className={classes.resizeHandle} onMouseDown={startResizing} />
            )}
            {isSpaceRoute && <SpaceSidebar />}
            {isSettingsRoute && <SettingsSidebar />}
            {showGlobalSidebar && <GlobalSidebar />}
          </AppShell.Navbar>
        )}
        <AppShell.Main id={MAIN_CONTENT_ID} tabIndex={-1}>
          {isSettingsRoute ? (
            <Container size={900} pb={80}>
              {children}
            </Container>
          ) : (
            children
          )}
        </AppShell.Main>

        {showAside && (
          <AppShell.Aside
            id={ASIDE_PANEL_ID}
            tabIndex={-1}
            className={classes.aside}
            p="md"
            withBorder={false}
            aria-label={
              asideTab === "comments"
                ? t("Comments")
                : asideTab === "toc"
                  ? t("Table of contents")
                  : asideTab === "chat"
                    ? t("AI Chat")
                    : asideTab === "details"
                      ? t("Details")
                      : asideTab === "themes"
                        ? t("Theme")
                        : undefined
            }
          >
            <Aside />
          </AppShell.Aside>
        )}
      </AppShell>
    </>
  );
}
