import bytes from "bytes";
import { castToBoolean } from "@/lib/utils.tsx";
import { AvatarIconType } from "@/features/attachments/types/attachment.types.ts";
import { sanitizeUrl } from "@docmost/editor-ext";

declare global {
  interface Window {
    CONFIG?: Record<string, string>;
  }
}

export function getAppName(): string {
  return "Docmost";
}

export function getAppUrl(): string {
  return `${window.location.protocol}//${window.location.host}`;
}

export function getServerAppUrl(): string {
  return getConfigValue("APP_URL");
}

export function getPlanePublicUrl(): string {
  return getConfigValue("PLANE_PUBLIC_URL", getAppUrl());
}

export function isPlaneManagedAuth(): boolean {
  return getConfigValue("PLANE_AUTH_MODE", "hybrid") === "managed";
}

const PLANE_RETURN_PATH_KEY = "plane.returnPath";

export function getPlaneReturnUrl(): string {
  const queryPath = new URLSearchParams(window.location.search).get("return");
  if (isSafeRelativePath(queryPath)) {
    window.sessionStorage.setItem(PLANE_RETURN_PATH_KEY, queryPath);
  }
  const storedPath = window.sessionStorage.getItem(PLANE_RETURN_PATH_KEY);
  const returnPath = isSafeRelativePath(storedPath) ? storedPath : "/";
  return new URL(returnPath, getPlanePublicUrl()).toString();
}

function isSafeRelativePath(value: string | null): value is string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return false;
  // Browsers normalize backslashes as URL separators. Reject them so a path
  // that looks relative here cannot become an external navigation later.
  if (value.includes("\\")) return false;
  // Do not persist control characters into a cross-application navigation.
  if (
    [...value].some((character) => {
      const code = character.charCodeAt(0);
      return code < 0x20 || code === 0x7f;
    })
  ) {
    return false;
  }
  try {
    const planeOrigin = new URL(getPlanePublicUrl()).origin;
    return new URL(value, planeOrigin).origin === planeOrigin;
  } catch {
    return false;
  }
}

export function getAppBasePath(): string {
  const value = getConfigValue("APP_BASE_PATH", "").trim();
  if (!value || value === "/") return "";
  return `/${value.replace(/^\/+|\/+$/g, "")}`;
}

export function getBackendUrl(): string {
  return getAppUrl() + getAppBasePath() + "/api";
}

export function getAppPath(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return getAppBasePath() + normalizedPath;
}

export function stripAppBasePath(path: string): string {
  const basePath = getAppBasePath();
  if (!basePath) return path;
  if (path === basePath) return "/";
  return path.startsWith(`${basePath}/`) ? path.slice(basePath.length) : path;
}

export function getCollaborationUrl(): string {
  const baseUrl =
    getConfigValue("COLLAB_URL") ||
    (import.meta.env.DEV ? process.env.APP_URL : getAppUrl());

  const collabUrl = new URL("/collab", baseUrl);
  collabUrl.protocol = collabUrl.protocol === "https:" ? "wss:" : "ws:";
  return collabUrl.toString();
}

export function getSubdomainHost(): string {
  return getConfigValue("SUBDOMAIN_HOST");
}

export function isCloud(): boolean {
  return castToBoolean(getConfigValue("CLOUD"));
}

export function getAvatarUrl(
  avatarUrl: string,
  type: AvatarIconType = AvatarIconType.AVATAR,
) {
  if (!avatarUrl) return null;
  if (avatarUrl?.startsWith("http")) return avatarUrl;

  return getBackendUrl() + `/attachments/img/${type}/` + encodeURI(avatarUrl);
}

export function getSpaceUrl(spaceSlug: string) {
  return "/s/" + spaceSlug;
}

export function getFileUrl(src: string) {
  if (!src) return src;
  if (src.startsWith("http")) return src;
  if (src.startsWith("/api/")) {
    // Remove the '/api' prefix
    return getBackendUrl() + src.substring(4);
  }
  if (src.startsWith("/files/")) {
    return getBackendUrl() + src;
  }
  return sanitizeUrl(src);
}

export function getFileUploadSizeLimit() {
  const limit = getConfigValue("FILE_UPLOAD_SIZE_LIMIT", "50mb");
  return bytes(limit);
}

export function getFileImportSizeLimit() {
  const limit = getConfigValue("FILE_IMPORT_SIZE_LIMIT", "200mb");
  return bytes(limit);
}

export function getDrawioUrl() {
  return getConfigValue("DRAWIO_URL", "");
}

export function getBillingTrialDays() {
  return getConfigValue("BILLING_TRIAL_DAYS");
}

function getConfigValue(key: string, defaultValue: string = undefined): string {
  const rawValue = import.meta.env.DEV
    ? process?.env?.[key]
    : window?.CONFIG?.[key];
  return rawValue ?? defaultValue;
}
