import {
  Navigate,
  Route,
  Routes,
  useNavigate,
  useParams,
} from "react-router-dom";
import { lazy, Suspense, useEffect } from "react";
import { Error404 } from "@/components/ui/error-404.tsx";
import {
  getPlanePublicUrl,
  isCloud,
  isPlaneManagedAuth,
} from "@/lib/config.ts";
import { useTranslation } from "react-i18next";
import { useRedirectToCloudSelect } from "@/hooks/use-redirect-to-cloud-select";
import { useTrackOrigin } from "@/hooks/use-track-origin";
import LocalUnavailable from "@/pages/local-unavailable";
import { buildPageUrl } from "@/features/page/page.utils.ts";
import type { IPage } from "@/features/page/types/page.types.ts";

const AccountPreferences = lazy(
  () => import("@/pages/settings/account/account-preferences.tsx"),
);
const AccountSettings = lazy(
  () => import("@/pages/settings/account/account-settings"),
);
const AuditLogs = lazy(() =>
  import("@/features/audit").then((m) => ({ default: m.AuditLogPage })),
);
const BasePage = lazy(
  () => import("@/features/base/components/base-page"),
);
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
const PdfRenderPage = lazy(
  () => import("@/features/pdf-export/components/pdf-render-view.tsx"),
);
const SetupWorkspace = lazy(() => import("@/pages/auth/setup-workspace.tsx"));
const ShareLayout = lazy(
  () => import("@/features/share/components/share-layout.tsx"),
);
const ShareRedirect = lazy(() => import("@/pages/share/share-redirect.tsx"));
const SharedPage = lazy(() => import("@/pages/share/shared-page.tsx"));
const Shares = lazy(() => import("@/pages/settings/shares/shares.tsx"));
const SpaceHome = lazy(() => import("@/pages/space/space-home.tsx"));
const SpaceFiles = lazy(() => import("@/pages/space/space-files.tsx"));
const Spaces = lazy(() => import("@/pages/settings/space/spaces.tsx"));
const SpacesPage = lazy(() => import("@/pages/spaces/spaces.tsx"));
const SpaceTrash = lazy(() => import("@/pages/space/space-trash.tsx"));
const TemplateEditor = lazy(() =>
  import("@/features/template").then((m) => ({ default: m.TemplateEditor })),
);
const TemplateGallery = lazy(() =>
  import("@/features/template").then((m) => ({ default: m.TemplateGallery })),
);
const UserApiKeys = lazy(() =>
  import("@/features/api-key").then((m) => ({ default: m.AccountApiKeys })),
);
const WorkspaceMembers = lazy(
  () => import("@/pages/settings/workspace/workspace-members"),
);
const WorkspaceSettings = lazy(
  () => import("@/pages/settings/workspace/workspace-settings"),
);
const WorkspaceApiKeys = lazy(() =>
  import("@/features/api-key").then((m) => ({ default: m.WorkspaceApiKeys })),
);
const VerifiedPagesList = lazy(() =>
  import("@/features/page-verification").then((m) => ({
    default: m.VerifiedPagesList,
  })),
);

function RouteFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-0 text-sm text-gray-6 dark:bg-dark-8 dark:text-dark-2">
      Loading wiki…
    </div>
  );
}

function TemplateGalleryRoute() {
  const navigate = useNavigate();
  return (
    <TemplateGallery
      onNavigateToEditor={(templateId) => navigate(`/templates/${templateId}`)}
      onNavigateToPage={(page: IPage) =>
        navigate(buildPageUrl(page.space?.slug, page.slugId, page.title))
      }
    />
  );
}

function TemplateEditorRoute() {
  const navigate = useNavigate();
  const { templateId } = useParams();
  return (
    <TemplateEditor
      templateId={templateId ?? ""}
      onBack={() => navigate("/templates")}
    />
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
                <LocalUnavailable feature="MFA" />
              )
            }
          />
          <Route
            path={"/login/mfa/setup"}
            element={
              isPlaneManagedAuth() ? (
                <PlaneManagedAuthRedirect />
              ) : (
                <LocalUnavailable feature="MFA" />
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
            <Route path={"/templates"} element={<TemplateGalleryRoute />} />
            <Route
              path={"/templates/:templateId"}
              element={<TemplateEditorRoute />}
            />
            <Route path={"/s/:spaceSlug"} element={<SpaceHome />} />
            <Route path={"/s/:spaceSlug/files-browser"} element={<SpaceFiles />} />
            <Route path={"/s/:spaceSlug/trash"} element={<SpaceTrash />} />
            <Route
              path={"/s/:spaceSlug/p/:pageSlug/files"}
              element={<PageFiles />}
            />
            <Route path={"/s/:spaceSlug/p/:pageSlug"} element={<Page />} />

            <Route path={"/base/:pageId"} element={<BasePage />} />

            <Route path={"/settings"}>
              <Route path={"account/profile"} element={<AccountSettings />} />
              <Route
                path={"account/preferences"}
                element={<AccountPreferences />}
              />
              <Route path={"account/api-keys"} element={<UserApiKeys />} />
              <Route path={"workspace"} element={<WorkspaceSettings />} />
              <Route path={"members"} element={<WorkspaceMembers />} />
              <Route path={"api-keys"} element={<WorkspaceApiKeys />} />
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
              <Route path={"verifications"} element={<VerifiedPagesList />} />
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
