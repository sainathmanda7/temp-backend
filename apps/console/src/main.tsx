import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router";
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { IconContext } from "@phosphor-icons/react";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/hanken-grotesk";
import "@fontsource-variable/jetbrains-mono";
import "./index.css";
import { isApiError } from "./api/client";
import { router } from "./app/router";
import { USE_MOCKS } from "./config";
import { SessionProvider, sessionQueryKey } from "./session/SessionProvider";

/**
 * These errors mean the session we hold is out of date (plan changed, limit used
 * up, account went read-only, someone switched brand in another tab). Reload it
 * so menus, locks and meters catch up without a page refresh.
 */
const SESSION_CHANGING_ERRORS = new Set([
  "feature_not_in_plan",
  "limit_reached",
  "tenant_read_only",
  "tenant_suspended",
  "tenant_changed",
  "forbidden",
]);
const refreshSessionOn = (error: unknown) => {
  if (isApiError(error) && SESSION_CHANGING_ERRORS.has(error.code))
    void queryClient.invalidateQueries({ queryKey: sessionQueryKey });
};

const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({ onError: refreshSessionOn }),
  mutationCache: new MutationCache({ onError: refreshSessionOn }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      // Retrying a "not in your plan" or "not found" answer never helps.
      retry: (count, error) => count < 2 && !(isApiError(error) && error.status >= 400 && error.status < 500),
    },
  },
});

async function start() {
  if (USE_MOCKS) {
    const { startMocks } = await import("./mocks/browser");
    await startMocks();
  }
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        {/* Icons are decorative by default; meaningful ones get a label where used. */}
        <IconContext.Provider value={{ size: 18, weight: "regular", color: "currentColor", "aria-hidden": true }}>
          <SessionProvider>
            <RouterProvider router={router} />
          </SessionProvider>
        </IconContext.Provider>
      </QueryClientProvider>
    </StrictMode>,
  );
}

void start();
