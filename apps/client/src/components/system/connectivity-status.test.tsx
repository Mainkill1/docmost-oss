import { MantineProvider } from "@mantine/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ConnectivityStatus } from "./connectivity-status";

function setOnline(value: boolean) {
  Object.defineProperty(window.navigator, "onLine", {
    configurable: true,
    value,
  });
}

function renderStatus() {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidate = vi.spyOn(client, "invalidateQueries");
  render(
    <MantineProvider>
      <QueryClientProvider client={client}>
        <ConnectivityStatus />
      </QueryClientProvider>
    </MantineProvider>,
  );
  return invalidate;
}

describe("ConnectivityStatus", () => {
  afterEach(() => {
    vi.useRealTimers();
    setOnline(true);
  });

  it("shows an offline warning and refreshes cached content on reconnect", async () => {
    vi.useFakeTimers();
    setOnline(false);
    const invalidate = renderStatus();
    expect(screen.getByRole("status").textContent).toContain("You are offline");

    await act(async () => {
      setOnline(true);
      window.dispatchEvent(new Event("online"));
    });
    expect(screen.getByRole("status").textContent).toContain("Back online");
    expect(invalidate).toHaveBeenCalledOnce();

    await act(async () => vi.advanceTimersByTime(4000));
    expect(screen.queryByRole("status")).toBeNull();
  });
});
