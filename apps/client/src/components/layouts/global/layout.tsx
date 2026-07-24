import { UserProvider } from "@/features/user/user-provider.tsx";
import { Outlet } from "react-router-dom";
import GlobalAppShell from "@/components/layouts/global/global-app-shell.tsx";
import React, { lazy, Suspense } from "react";
import { useSidebarSpace } from "@/features/space/hooks/use-sidebar-space.ts";

const SearchSpotlight = lazy(() =>
  import("@/features/search/components/search-spotlight.tsx").then(
    (module) => ({
      default: module.SearchSpotlight,
    }),
  ),
);

export default function Layout() {
  // Resolve the current space uniformly for normal routes (slug in URL) and the
  // base route (`/base/:pageId`, space resolved from the base's spaceId).
  const { space } = useSidebarSpace();

  return (
    <UserProvider>
      <GlobalAppShell>
        <Outlet />
      </GlobalAppShell>
      <Suspense fallback={null}>
        <SearchSpotlight spaceId={space?.id} />
      </Suspense>
    </UserProvider>
  );
}
