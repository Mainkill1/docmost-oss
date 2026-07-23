import { useAtom, useSetAtom } from "jotai";
import { currentUserAtom } from "@/features/user/atoms/current-user-atom";
import React, { useEffect, useState } from "react";
import useCurrentUser from "@/features/user/hooks/use-current-user";
import { useTranslation } from "react-i18next";
import { socketAtom } from "@/features/websocket/atoms/socket-atom.ts";
import { io } from "socket.io-client";
import { SOCKET_URL } from "@/features/websocket/types";
import { useQuerySubscription } from "@/features/websocket/use-query-subscription.ts";
import { useTreeSocket } from "@/features/websocket/use-tree-socket.ts";
import { useNotificationSocket } from "@/features/notification/hooks/use-notification-socket.ts";
import { useCollabToken } from "@/features/auth/queries/auth-query.tsx";
import { Error404 } from "@/components/ui/error-404.tsx";
import { useEntitlements } from "@/ee/entitlement/use-entitlements";
import { entitlementAtom } from "@/ee/entitlement/entitlement-atom";

export function UserProvider({ children }: React.PropsWithChildren) {
  const [, setCurrentUser] = useAtom(currentUserAtom);
  const { data, isLoading, error, isError } = useCurrentUser();
  const { i18n } = useTranslation();

  useEffect(() => {
    if (data && data.user && data.workspace) {
      setCurrentUser(data);
      i18n.changeLanguage(
        data.user.locale === "en" ? "en-US" : data.user.locale,
      );
      performance.mark("docmost-shell-ready");
    }
  }, [data, isLoading]);

  useEffect(() => {
    document.documentElement.lang =
      i18n.resolvedLanguage || i18n.language || "en-US";
  }, [i18n.language, i18n.resolvedLanguage]);

  if (isLoading) return <DocmostShellFallback />;

  if (isError && error?.["response"]?.status === 404) {
    return <Error404 />;
  }

  if (error) {
    return <DocmostShellFallback />;
  }

  return <AuthenticatedRuntime>{children}</AuthenticatedRuntime>;
}

function AuthenticatedRuntime({ children }: React.PropsWithChildren) {
  const [runtimeReady, setRuntimeReady] = useState(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      performance.mark("docmost-content-ready");
      setRuntimeReady(true);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <>
      {children}
      {runtimeReady && <DeferredAuthenticatedRuntime />}
    </>
  );
}

function DeferredAuthenticatedRuntime() {
  const setEntitlements = useSetAtom(entitlementAtom);
  const { data: entitlements } = useEntitlements();
  const [, setSocket] = useAtom(socketAtom);

  useCollabToken();
  useQuerySubscription();
  useTreeSocket();
  useNotificationSocket();

  useEffect(() => {
    const newSocket = io(SOCKET_URL, {
      transports: ["websocket"],
      withCredentials: true,
    });

    // Jotai's inferred setter for this externally typed Socket atom is `never`
    // even though the runtime atom is writable.
    // @ts-expect-error the socket atom accepts Socket | null at runtime
    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
    };
  }, [setSocket]);

  useEffect(() => {
    if (entitlements) {
      setEntitlements(entitlements);
    }
  }, [entitlements, setEntitlements]);

  return null;
}

function DocmostShellFallback() {
  return (
    <div
      aria-label="Loading wiki"
      style={{
        alignItems: "center",
        background: "var(--mantine-color-body)",
        color: "var(--mantine-color-dimmed)",
        display: "flex",
        inset: 0,
        justifyContent: "center",
        position: "fixed",
      }}
    >
      Loading wiki…
    </div>
  );
}
