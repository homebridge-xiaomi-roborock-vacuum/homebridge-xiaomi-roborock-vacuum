import type { HandlerDeps } from "./handlers.js";

/**
 * The demo mode (`XRV_UI_DEMO=1` in Homebridge's environment): made-up accounts, vacuums and map, for screenshots and
 * for trying the page without an account or a robot. The demo is only loaded when it's on.
 *
 * @param env The environment of the settings page's server
 * @returns The demo's dependencies, or `undefined` (the real ones)
 */
export async function demoDeps(
  env: NodeJS.ProcessEnv
): Promise<HandlerDeps | undefined> {
  if (!env.XRV_UI_DEMO || env.XRV_UI_DEMO === "0") return undefined;
  const { createDemoDeps } = await import("./demo_deps.js");
  return createDemoDeps();
}
