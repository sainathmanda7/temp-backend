import { Card, EmptyState, PageHeader } from "@myntup/ui";

/** Included in the plan, but the integrations are not built yet. Say so honestly. */
export function MarketplacesPage() {
  return (
    <>
      <PageHeader title="Marketplaces" description="Sell on marketplaces with one stock count and one order list." />
      <Card>
        <EmptyState
          title="Marketplace connections are on the way"
          body="Your plan includes them. We’ll let you know as each marketplace becomes available, and help you connect it."
        />
      </Card>
    </>
  );
}
