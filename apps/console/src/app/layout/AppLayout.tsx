import { Suspense, useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router";
import { ListIcon } from "@phosphor-icons/react";
import { Drawer, Logo, Notice } from "@myntup/ui";
import { formatDate } from "@myntup/ui/format";
import { useSession } from "@/session/SessionProvider";
import { Sidebar } from "./Sidebar";

export function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { pathname } = useLocation();

  // Move focus to the page on navigation so screen readers announce the new page.
  useEffect(() => {
    document.getElementById("main")?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="min-h-full lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-walnut px-3 py-2 text-walnut-ink focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>

      <aside className="sticky top-0 hidden h-dvh border-r border-sand bg-linen lg:block">
        <Sidebar />
      </aside>

      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-sand bg-paper/95 px-4 backdrop-blur lg:hidden">
        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          className="grid size-9 place-items-center rounded-md text-ink hover:bg-linen"
          aria-label="Open menu"
        >
          <ListIcon size={22} />
        </button>
        <Logo size={22} />
      </header>
      <Drawer open={menuOpen} onOpenChange={setMenuOpen} label="Menu">
        <div className="h-full bg-linen">
          <Sidebar onNavigate={() => setMenuOpen(false)} />
        </div>
      </Drawer>

      <main id="main" tabIndex={-1} className="min-w-0 outline-none">
        <StatusBanners />
        <div className="mx-auto w-full max-w-[1240px] px-4 pt-6 pb-16 sm:px-6 lg:px-10 lg:pt-9">
          <Suspense fallback={null}>
            <Outlet />
          </Suspense>
        </div>
      </main>
    </div>
  );
}

/** Account-level states everyone on the team should see. */
function StatusBanners() {
  const { access, impersonation } = useSession();
  return (
    <div className="empty:hidden">
      {impersonation ? (
        <div className="bg-ink px-4 py-2 text-center text-[13px] text-paper">
          {impersonation.by} from myntup support is viewing this store (
          {impersonation.mode === "read_only" ? "read only" : "can make changes"}) · {impersonation.reason}
        </div>
      ) : null}
      {access.status === "past_due" && access.graceUntil ? (
        <div className="px-4 pt-4 sm:px-6 lg:px-10">
          <Notice tone="warn">
            Your last payment didn’t go through. Everything keeps working until {formatDate(access.graceUntil)}; after that the
            console becomes read-only. Your website keeps taking orders either way.
          </Notice>
        </div>
      ) : null}
      {access.status === "read_only" ? (
        <div className="px-4 pt-4 sm:px-6 lg:px-10">
          <Notice tone="bad">
            This console is read-only until the plan is renewed. Your website and app keep taking orders.
          </Notice>
        </div>
      ) : null}
    </div>
  );
}
