import { UserProvider } from "@/features/user/user-provider.tsx";
import { Outlet, useParams } from "react-router-dom";
import GlobalAppShell from "@/components/layouts/global/global-app-shell.tsx";
import React, { lazy, Suspense } from "react";
import { useGetSpaceBySlugQuery } from "@/features/space/queries/space-query.ts";

const SearchSpotlight = lazy(() =>
  import("@/features/search/components/search-spotlight.tsx").then(
    (module) => ({
      default: module.SearchSpotlight,
    }),
  ),
);

export default function Layout() {
  const { spaceSlug } = useParams();
  const { data: space } = useGetSpaceBySlugQuery(spaceSlug);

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
