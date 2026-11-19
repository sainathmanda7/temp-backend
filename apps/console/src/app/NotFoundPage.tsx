import { ButtonLink, EmptyState } from "@myntup/ui";

export function NotFoundPage() {
  return (
    <div className="pt-10">
      <EmptyState
        title="This page doesn’t exist"
        body="The link may be old, or this page isn’t available to your account."
        action={
          <ButtonLink to="/" variant="primary">
            Go to Home
          </ButtonLink>
        }
      />
    </div>
  );
}
