import type { FeatureKey, Permission } from "@myntup/api-types";

/**
 * How each feature is explained to people. The backend decides WHO has a
 * feature (plans are data, set in the super-admin panel); this file only
 * decides how it is described on locked screens and the plan page.
 *
 * Adding a feature = add the key in the backend registry, in
 * @myntup/api-types, and here.
 */
export const FEATURE_INFO: Record<FeatureKey, { name: string; pitch: string; points?: string[] }> = {
  orders: { name: "Orders", pitch: "Every order from your website and app in one list." },
  catalog: { name: "Products", pitch: "Products, sizes and prices served to your storefronts." },
  inventory: { name: "Inventory", pitch: "Stock levels with warnings before you run out." },
  customers: { name: "Customers", pitch: "Who buys, how often, and who has stopped." },
  "storefront.api": { name: "Storefront API", pitch: "Connect your website or app to myntup." },
  "insights.reports": {
    name: "Reports",
    pitch: "See what sells, where, and how people pay, so you know what to restock and where to advertise.",
    points: [
      "Sales by day against the previous period",
      "Best cities, categories and payment methods",
      "Repeat customers, COD share and RTO rate over time",
    ],
  },
  "ai.assistant": {
    name: "Ask myntup",
    pitch: "Ask about your sales in plain English and get the answer with the numbers behind it.",
    points: [
      "“What sold best in Bengaluru last month?”",
      "“Which items will run out this week?”",
      "Every answer shows how it was calculated",
    ],
  },
  "ai.search": { name: "AI search", pitch: "Shoppers find products by describing them, on your website and app." },
  webhooks: { name: "Webhooks", pitch: "Tell your other tools the moment an order is placed, paid or shipped." },
  "team.custom_roles": { name: "Custom roles", pitch: "Create roles with exactly the access each person needs." },
  "channels.marketplaces": {
    name: "Marketplaces",
    pitch: "Sell on marketplaces with stock and orders kept in step with myntup.",
    points: ["One stock count across every channel", "Marketplace orders in the same order list", "Sales by channel in reports"],
  },
  "inventory.multi_location": { name: "Multiple locations", pitch: "Track stock in each warehouse and store separately." },
};

/** Which permission a feature's main screen needs. Missing permission = the screen is hidden. */
export const FEATURE_PERMISSION: Partial<Record<FeatureKey, Permission>> = {
  orders: "orders.read",
  catalog: "products.read",
  inventory: "inventory.read",
  customers: "customers.read",
  "storefront.api": "storefronts.manage",
  "insights.reports": "insights.read",
  "ai.assistant": "assistant.use",
  "channels.marketplaces": "settings.store",
};
