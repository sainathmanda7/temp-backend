import { createContext, useContext, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Plan, Session } from "@myntup/api-types";
import { Button, FullPageMessage } from "@myntup/ui";
import { api, setTenant } from "@/api/client";

const SessionContext = createContext<Session | null>(null);

export const sessionQueryKey = ["session"] as const;
export const plansQueryKey = ["plans"] as const;

/**
 * Loads who is signed in, which brand (tenant) they are working on, what that
 * brand's plan includes and what this person's role allows. Everything below
 * this provider can assume a session exists.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const { data, error, refetch, isRefetching } = useQuery({
    queryKey: sessionQueryKey,
    queryFn: async ({ signal }) => {
      const session = await api<Session>("/session", { signal });
      // Set here, not in an effect: child components start their own requests before parent effects run.
      setTenant(session.tenant.id);
      return session;
    },
    staleTime: 60_000,
  });

  // Only block the whole app when there is nothing to show. A failed background
  // refresh keeps the last good session on screen.
  if (data) return <SessionContext.Provider value={data}>{children}</SessionContext.Provider>;
  if (error)
    return (
      <FullPageMessage
        tone="alert"
        title="We couldn’t open your store"
        body="Check your connection and try again. If it keeps happening, myntup may be having trouble; we’ll be back shortly."
        action={
          <Button variant="primary" onClick={() => refetch()} disabled={isRefetching}>
            {isRefetching ? "Trying…" : "Try again"}
          </Button>
        }
      />
    );
  return <FullPageMessage title="Opening your store…" />;
}

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useSession must be used inside <SessionProvider>");
  return session;
}

/** Public plans, used to say which plan unlocks a feature. Rarely changes. */
export function usePlans() {
  return useQuery({
    queryKey: plansQueryKey,
    queryFn: ({ signal }) => api<Plan[]>("/plans", { signal }),
    staleTime: 30 * 60_000,
  });
}
