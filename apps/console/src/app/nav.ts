import type { Icon } from "@phosphor-icons/react";
import {
  ChartLineUpIcon,
  ChatCircleTextIcon,
  CodeIcon,
  CreditCardIcon,
  HouseIcon,
  PackageIcon,
  ReceiptIcon,
  StorefrontIcon,
  TagIcon,
  UsersIcon,
} from "@phosphor-icons/react";
import type { FeatureKey, Permission } from "@myntup/api-types";

export interface NavItem {
  to: string;
  label: string;
  icon: Icon;
  /** Shown only when the plan includes it (or locked with a plan tag, see access.ts). */
  feature?: FeatureKey;
  /** For pages that are not a plan feature, e.g. billing. */
  permission?: Permission;
}

/** The order is the order of daily work: what to do, what's in stock, how it's going, setup. */
export const NAV: { label: string | null; items: NavItem[] }[] = [
  {
    label: null,
    items: [
      { to: "/", label: "Home", icon: HouseIcon },
      { to: "/orders", label: "Orders", icon: ReceiptIcon, feature: "orders" },
      { to: "/products", label: "Products", icon: TagIcon, feature: "catalog" },
      { to: "/inventory", label: "Inventory", icon: PackageIcon, feature: "inventory" },
      { to: "/customers", label: "Customers", icon: UsersIcon, feature: "customers" },
    ],
  },
  {
    label: "Insights",
    items: [
      { to: "/reports", label: "Reports", icon: ChartLineUpIcon, feature: "insights.reports" },
      { to: "/ask", label: "Ask myntup", icon: ChatCircleTextIcon, feature: "ai.assistant" },
    ],
  },
  {
    label: "Channels",
    items: [{ to: "/marketplaces", label: "Marketplaces", icon: StorefrontIcon, feature: "channels.marketplaces" }],
  },
  {
    label: "Settings",
    items: [
      { to: "/developers", label: "Developers", icon: CodeIcon, feature: "storefront.api" },
      { to: "/settings/plan", label: "Plan & billing", icon: CreditCardIcon, permission: "settings.billing" },
    ],
  },
];
