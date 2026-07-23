import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getAppPath,
  getBackendUrl,
  getPlaneReturnUrl,
  stripAppBasePath,
  isPlaneManagedAuth,
} from "./config";

describe("getPlaneReturnUrl", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  it("keeps a safe relative return path on the Plane origin", () => {
    window.history.replaceState(
      {},
      "",
      "/wiki/s/plane-project?return=%2Facme%2Fprojects%2F1%3Fdocmost_returned%3D1",
    );

    expect(getPlaneReturnUrl()).toBe(
      "http://localhost:3000/acme/projects/1?docmost_returned=1",
    );
  });

  it.each([
    "%2F%2Fevil.example%2Fescape",
    "%2F%5C%5Cevil.example%2Fescape",
    "%2Facme%2F%00pages",
  ])("falls back for unsafe return path %s", (encodedPath) => {
    window.history.replaceState({}, "", `/wiki?return=${encodedPath}`);

    expect(getPlaneReturnUrl()).toBe("http://localhost:3000/");
  });
});

describe("base-path URLs", () => {
  beforeEach(() => {
    vi.stubEnv("APP_BASE_PATH", "/wiki");
  });

  afterEach(() => vi.unstubAllEnvs());

  it("keeps API and authentication paths inside the Docmost mount", () => {
    expect(getBackendUrl()).toBe("http://localhost:3000/wiki/api");
    expect(getAppPath("/login")).toBe("/wiki/login");
  });

  it("maps browser paths back to routes relative to the router basename", () => {
    expect(stripAppBasePath("/wiki/home")).toBe("/home");
    expect(stripAppBasePath("/wiki")).toBe("/");
    expect(stripAppBasePath("/unrelated")).toBe("/unrelated");
  });
});

describe("Plane managed authentication", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("is opt-in", () => {
    expect(isPlaneManagedAuth()).toBe(false);
    vi.stubEnv("PLANE_AUTH_MODE", "managed");
    expect(isPlaneManagedAuth()).toBe(true);
  });
});
