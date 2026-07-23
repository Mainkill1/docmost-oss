import { Alert } from "@mantine/core";
import { IconCloudCheck, IconCloudOff } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";

export function ConnectivityStatus() {
  const queryClient = useQueryClient();
  const [online, setOnline] = useState(() =>
    typeof navigator === "undefined" ? true : navigator.onLine,
  );
  const [reconnected, setReconnected] = useState(false);

  useEffect(() => {
    let reconnectTimer: number | undefined;
    const handleOffline = () => {
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      setReconnected(false);
      setOnline(false);
    };
    const handleOnline = () => {
      setOnline(true);
      setReconnected(true);
      void queryClient.invalidateQueries();
      reconnectTimer = window.setTimeout(() => setReconnected(false), 4000);
    };

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    return () => {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
    };
  }, [queryClient]);

  if (online && !reconnected) return null;

  return (
    <Alert
      role="status"
      aria-live="polite"
      color={online ? "green" : "yellow"}
      icon={online ? <IconCloudCheck size={18} /> : <IconCloudOff size={18} />}
      title={online ? "Back online" : "You are offline"}
      pos="fixed"
      bottom="md"
      left="50%"
      style={{ transform: "translateX(-50%)", zIndex: 10001, width: "min(92vw, 28rem)" }}
    >
      {online
        ? "Content is refreshing now."
        : "Open pages remain visible, but changes and attachments need a connection."}
    </Alert>
  );
}
