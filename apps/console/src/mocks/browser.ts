import { setupWorker } from "msw/browser";
import { handlers, restoreDemo } from "./handlers";

export async function startMocks() {
  restoreDemo();
  await setupWorker(...handlers).start({
    onUnhandledRequest: "bypass",
    quiet: true,
  });
}
