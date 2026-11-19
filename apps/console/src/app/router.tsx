import { lazy, type ComponentType, type ReactNode } from "react";
import { createBrowserRouter, type RouteObject } from "react-router";
import type { FeatureKey, Permission } from "@myntup/api-types";
import { RequireFeature } from "@/entitlements/RequireFeature";
import { useAccess } from "@/entitlements/useAccess";
import { AppLayout } from "./layout/AppLayout";
import { NotFoundPage } from "./NotFoundPage";
import { RouteError } from "./RouteError";

/** Each page is its own download, so the first load stays small. */
const page = <K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) =>
  lazy(() => load().then((m) => ({ default: m[name] })));

const HomePage = page(() => import("@/features/home/HomePage"), "HomePage");
const OrdersPage = page(() => import("@/features/orders/OrdersPage"), "OrdersPage");
const OrderDetailPage = page(() => import("@/features/orders/OrderDetailPage"), "OrderDetailPage");
const ProductsPage = page(() => import("@/features/catalog/ProductsPage"), "ProductsPage");
const InventoryPage = page(() => import("@/features/inventory/InventoryPage"), "InventoryPage");
const CustomersPage = page(() => import("@/features/customers/CustomersPage"), "CustomersPage");
const ReportsPage = page(() => import("@/features/insights/ReportsPage"), "ReportsPage");
const AskPage = page(() => import("@/features/assistant/AskPage"), "AskPage");
const MarketplacesPage = page(() => import("@/features/marketplaces/MarketplacesPage"), "MarketplacesPage");
const DevelopersPage = page(() => import("@/features/developers/DevelopersPage"), "DevelopersPage");
const PlanPage = page(() => import("@/features/billing/PlanPage"), "PlanPage");

function RequirePermission({ permission, children }: { permission: Permission; children: ReactNode }) {
  return useAccess().can(permission) ? <>{children}</> : <NotFoundPage />;
}

const gated = (path: string, feature: FeatureKey, Page: ComponentType): RouteObject => ({
  path,
  element: (
    <RequireFeature feature={feature}>
      <Page />
    </RequireFeature>
  ),
});

export const router = createBrowserRouter([
  {
    element: <AppLayout />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <HomePage /> },
      gated("orders", "orders", OrdersPage),
      gated("orders/:orderId", "orders", OrderDetailPage),
      gated("products", "catalog", ProductsPage),
      gated("inventory", "inventory", InventoryPage),
      gated("customers", "customers", CustomersPage),
      gated("reports", "insights.reports", ReportsPage),
      gated("ask", "ai.assistant", AskPage),
      gated("marketplaces", "channels.marketplaces", MarketplacesPage),
      gated("developers", "storefront.api", DevelopersPage),
      {
        path: "settings/plan",
        element: (
          <RequirePermission permission="settings.billing">
            <PlanPage />
          </RequirePermission>
        ),
      },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
]);
