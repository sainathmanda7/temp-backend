import { useRouteError } from "react-router";
import { Button, FullPageMessage } from "@myntup/ui";

/**
 * Last line of defence when a page crashes while rendering. A failed page
 * download after a deploy is the common case, and reloading fixes it.
 */
export function RouteError() {
  const error = useRouteError();
  if (import.meta.env.DEV) console.error(error);
  return (
    <FullPageMessage
      tone="alert"
      title="Something went wrong on this page"
      body="Reloading usually fixes it. If it doesn’t, let us know what you were doing and we’ll look into it."
      action={
        <Button variant="primary" onClick={() => window.location.reload()}>
          Reload
        </Button>
      }
    />
  );
}
