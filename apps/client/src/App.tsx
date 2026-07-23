import { Navigate, Route, Routes } from "react-router-dom";
import { lazy, Suspense, useEffect } from "react";
import { Error404 } from "@/components/ui/error-404.tsx";
import {
  getPlanePublicUrl,
  isCloud,
  isPlaneManagedAuth,
} from "@/lib/config.ts";
import { useTranslation } from "react-i18next";
import { useRedirectToCloudSelect } from "@/ee/hooks/use-redirect-to-cloud-select.tsx";
import { useTrackOrigin } from "@/hooks/use-track-origin";
import LocalUnavailable from "@/pages/local-unavailable";

const AccountPreferences = lazy(
  () => import("@/pages/settings/account/account-preferences.tsx"),
);
const AccountSettings = lazy(
  () => import("@/pages/settings/account/account-settings"),
);
const AuditLogs = lazy(() => import("@/ee/audit/pages/audit-logs"));
const FavoritesPage = lazy(() => import("@/pages/favorites/favorites-page"));
const ForgotPassword = lazy(() => import("@/pages/auth/forgot-password.tsx"));
const GroupInfo = lazy(() => import("./pages/settings/group/group-info"));
const Groups = lazy(() => import("@/pages/settings/group/groups"));
const Home = lazy(() => import("@/pages/dashboard/home"));
const InviteSignup = lazy(() => import("@/pages/auth/invite-signup.tsx"));
const LabelPage = lazy(() => import("@/pages/label/label-page"));
const Layout = lazy(() => import("@/components/layouts/global/layout.tsx"));
const LoginPage = lazy(() => import("@/pages/auth/login"));
const Page = lazy(() => import("@/pages/page/page"));
const PageFiles = lazy(() => import("@/pages/page/page-files"));
const PageRedirect = lazy(() => import("@/pages/page/page-redirect.tsx"));
const PasswordReset = lazy(() => import("./pages/auth/password-reset"));
const PdfRenderPage = lazy(() => import("@/ee/pdf-export/pdf-render-page.tsx"));
const SetupWorkspace = lazy(() => import("@/pages/auth/setup-workspace.tsx"));
const ShareLayout = lazy(
  () => import("@/features/share/components/share-layout.tsx"),
);
const ShareRedirect = lazy(() => import("@/pages/share/share-redirect.tsx"));
const SharedPage = lazy(() => import("@/pages/share/shared-page.tsx"));
const Shares = lazy(() => import("@/pages/settings/shares/shares.tsx"));
const SpaceHome = lazy(() => import("@/pages/space/space-home.tsx"));
const Spaces = lazy(() => import("@/pages/settings/space/spaces.tsx"));
const SpacesPage = lazy(() => import("@/pages/spaces/spaces.tsx"));
const SpaceTrash = lazy(() => import("@/pages/space/space-trash.tsx"));
const TemplateEditor = lazy(
  () => import("@/ee/template/pages/template-editor"),
);
const TemplateList = lazy(() => import("@/ee/template/pages/template-list"));
const UserApiKeys = lazy(() => import("@/ee/api-key/pages/user-api-keys"));
const WorkspaceMembers = lazy(
  () => import("@/pages/settings/workspace/workspace-members"),
);
const WorkspaceSettings = lazy(
  () => import("@/pages/settings/workspace/workspace-settings"),
);
const MfaChallengePage = lazy(() =>
  import("@/ee/mfa/pages/mfa-challenge-page").then((module) => ({
    default: module.MfaChallengePage,
  })),
);
const MfaSetupRequiredPage = lazy(() =>
  import("@/ee/mfa/pages/mfa-setup-required-page").then((module) => ({
    default: module.MfaSetupRequiredPage,
  })),
);

function RouteFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-0 text-sm text-gray-6 dark:bg-dark-8 dark:text-dark-2">
      Loading wiki…
    </div>
  );
}

function PlaneManagedAuthRedirect() {
  useEffect(() => {
    window.location.replace(getPlanePublicUrl());
  }, []);
  return null;
}

export default function App() {
  const { t } = useTranslation();
  useRedirectToCloudSelect();
  useTrackOrigin();
  const localAuthElement = isPlaneManagedAuth() ? (
    <PlaneManagedAuthRedirect />
  ) : (
    <LoginPage />
  );

  return (
    <>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route index element={<Navigate to="/home" />} />
          <Route path={"/login"} element={localAuthElement} />
          <Route
            path={"/invites/:invitationId"}
            element={
              isPlaneManagedAuth() ? (
                <PlaneManagedAuthRedirect />
              ) : (
                <InviteSignup />
              )
            }
          />
          <Route
            path={"/forgot-password"}
            element={
              isPlaneManagedAuth() ? (
                <PlaneManagedAuthRedirect />
              ) : (
                <ForgotPassword />
              )
            }
          />
          <Route
            path={"/password-reset"}
            element={
              isPlaneManagedAuth() ? (
                <PlaneManagedAuthRedirect />
              ) : (
                <PasswordReset />
              )
            }
          />
          <Route
            path={"/login/mfa"}
            element={
              isPlaneManagedAuth() ? (
                <PlaneManagedAuthRedirect />
              ) : (
                <MfaChallengePage />
              )
            }
          />
          <Route
            path={"/login/mfa/setup"}
            element={
              isPlaneManagedAuth() ? (
                <PlaneManagedAuthRedirect />
              ) : (
                <MfaSetupRequiredPage />
              )
            }
          />

          {!isCloud() && (
            <Route
              path={"/setup/register"}
              element={
                isPlaneManagedAuth() ? (
                  <PlaneManagedAuthRedirect />
                ) : (
                  <SetupWorkspace />
                )
              }
            />
          )}

          {isCloud() && (
            <>
              <Route
                path={"/create"}
                element={
                  <LocalUnavailable feature="Cloud workspace creation" />
                }
              />
              <Route
                path={"/select"}
                element={
                  <LocalUnavailable feature="Cloud workspace selection" />
                }
              />
              <Route
                path={"/verify-email"}
                element={
                  <LocalUnavailable feature="Cloud email verification" />
                }
              />
            </>
          )}

          <Route element={<ShareLayout />}>
            <Route
              path={"/share/:shareId/p/:pageSlug"}
              element={<SharedPage />}
            />
            <Route path={"/share/p/:pageSlug"} element={<SharedPage />} />
          </Route>

          <Route path={"/pdf-render/:pageId"} element={<PdfRenderPage />} />
          <Route path={"/share/:shareId"} element={<ShareRedirect />} />
          <Route path={"/p/:pageSlug"} element={<PageRedirect />} />

          <Route element={<Layout />}>
            <Route path={"/home"} element={<Home />} />
            <Route
              path={"/ai"}
              element={<LocalUnavailable feature="AI chat" />}
            />
            <Route
              path={"/ai/chat/:chatId"}
              element={<LocalUnavailable feature="AI chat" />}
            />
            <Route path={"/spaces"} element={<SpacesPage />} />
            <Route path={"/favorites"} element={<FavoritesPage />} />
            <Route path={"/labels/:labelName"} element={<LabelPage />} />
            <Route path={"/templates"} element={<TemplateList />} />
            <Route
              path={"/templates/:templateId"}
              element={<TemplateEditor />}
            />
            <Route path={"/s/:spaceSlug"} element={<SpaceHome />} />
            <Route path={"/s/:spaceSlug/trash"} element={<SpaceTrash />} />
            <Route
              path={"/s/:spaceSlug/p/:pageSlug/files"}
              element={<PageFiles />}
            />
            <Route path={"/s/:spaceSlug/p/:pageSlug"} element={<Page />} />

            <Route
              path={"/base/:pageId"}
              element={<LocalUnavailable feature="Bases" />}
            />

            <Route path={"/settings"}>
              <Route path={"account/profile"} element={<AccountSettings />} />
              <Route
                path={"account/preferences"}
                element={<AccountPreferences />}
              />
              <Route path={"account/api-keys"} element={<UserApiKeys />} />
              <Route path={"workspace"} element={<WorkspaceSettings />} />
              <Route path={"members"} element={<WorkspaceMembers />} />
              <Route
                path={"api-keys"}
                element={
                  <LocalUnavailable feature="Workspace API management" />
                }
              />
              <Route path={"groups"} element={<Groups />} />
              <Route path={"groups/:groupId"} element={<GroupInfo />} />
              <Route path={"spaces"} element={<Spaces />} />
              <Route path={"sharing"} element={<Shares />} />
              <Route
                path={"security"}
                element={<LocalUnavailable feature="Security and SSO" />}
              />
              <Route
                path={"ai"}
                element={<LocalUnavailable feature="AI settings" />}
              />
              <Route
                path={"ai/mcp"}
                element={<LocalUnavailable feature="MCP settings" />}
              />
              <Route path={"audit"} element={<AuditLogs />} />
              <Route
                path={"verifications"}
                element={<LocalUnavailable feature="Verified pages" />}
              />
              {!isCloud() && (
                <Route
                  path={"license"}
                  element={<LocalUnavailable feature="License management" />}
                />
              )}
              {isCloud() && (
                <Route
                  path={"billing"}
                  element={<LocalUnavailable feature="Cloud billing" />}
                />
              )}
            </Route>
          </Route>

          <Route path="*" element={<Error404 />} />
        </Routes>
      </Suspense>
    </>
  );
}
