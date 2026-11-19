import { NavLink } from "react-router";
import { useQuery } from "@tanstack/react-query";
import type { OrderList } from "@myntup/api-types";
import { cn, Logo } from "@myntup/ui";
import { api } from "@/api/client";
import { useAccess } from "@/entitlements/useAccess";
import { useSession } from "@/session/SessionProvider";
import { NAV, type NavItem } from "../nav";
import { AccountMenu } from "./AccountMenu";

/** Orders that need a person (confirm COD, pack). Shown as a count next to "Orders". */
function useOrdersWaiting(enabled: boolean) {
  const { data } = useQuery({
    queryKey: ["orders", { status: "all", page: 1, pageSize: 1 }],
    queryFn: ({ signal }) => api<OrderList>("/orders", { query: { pageSize: 1 }, signal }),
    enabled,
    staleTime: 60_000,
    select: (d) => d.counts.to_confirm + d.counts.to_pack,
  });
  return data ?? 0;
}

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const session = useSession();
  const access = useAccess();
  const waiting = useOrdersWaiting(access.feature("orders").kind === "available");

  const visible = (item: NavItem) => {
    if (item.permission && !access.can(item.permission)) return null;
    if (!item.feature) return { locked: null };
    const state = access.feature(item.feature);
    if (state.kind === "hidden") return null;
    return { locked: state.kind === "locked" ? (state.plan?.name ?? "Upgrade") : null };
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-15 items-center gap-2.5 px-5">
        <Logo compact size={26} />
        <div className="min-w-0 leading-tight">
          <div className="truncate text-[14px] font-semibold text-ink">{session.tenant.name}</div>
          <div className="flex items-center gap-1.5 text-[12px] text-muted">
            <span aria-hidden className={cn("size-1.5 rounded-full", session.tenant.status === "live" ? "bg-ok" : "bg-warn")} />
            {session.tenant.status === "live" ? "Store is live" : session.tenant.status === "setup" ? "Setting up" : "Paused"}
          </div>
        </div>
      </div>

      <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 pt-2 pb-4">
        {NAV.map((group) => {
          const items = group.items.map((item) => ({ item, v: visible(item) })).filter((x) => x.v !== null);
          if (items.length === 0) return null;
          return (
            <div key={group.label ?? "main"} className="mb-4">
              {group.label ? (
                <div className="px-2.5 pb-1.5 text-[11.5px] font-semibold tracking-[0.04em] text-muted uppercase">
                  {group.label}
                </div>
              ) : null}
              <ul className="grid gap-0.5">
                {items.map(({ item, v }) => (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.to === "/"}
                      onClick={onNavigate}
                      className={({ isActive }) =>
                        cn(
                          "group flex h-9 items-center gap-2.5 rounded-md px-2.5 text-[14px] transition-colors",
                          isActive
                            ? "bg-card font-semibold text-ink shadow-[0_0_0_1px_var(--sand)]"
                            : "text-muted hover:bg-sand/50 hover:text-ink",
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <item.icon
                            size={18}
                            weight={isActive ? "fill" : "regular"}
                            className={isActive ? "text-walnut" : undefined}
                          />
                          <span className="flex-1 truncate">{item.label}</span>
                          {v?.locked ? (
                            <span className="rounded-sm border border-sand-strong px-1.5 text-[11px] font-semibold text-muted">
                              {v.locked}
                            </span>
                          ) : item.to === "/orders" && waiting > 0 ? (
                            <span className="rounded-full bg-walnut px-1.5 text-[11.5px] font-semibold text-walnut-ink tabular">
                              {waiting}
                              <span className="sr-only"> waiting</span>
                            </span>
                          ) : null}
                        </>
                      )}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-sand p-3">
        <AccountMenu />
      </div>
    </div>
  );
}
