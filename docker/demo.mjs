#!/usr/bin/env node
/**
 * The settings page's demo mode, in Docker (see docker/README.md): a Homebridge with made-up Xiaomi and Roborock
 * accounts, vacuums and map (`XRV_UI_DEMO=1`, see src/homebridge-ui/demo_deps.ts).
 *
 *   node docker/demo.mjs                start it, and leave it running (http://localhost:8583)
 *   node docker/demo.mjs --screenshots  start it, take the docs' screenshots (images/settings/), and stop it
 *   node docker/demo.mjs --down         stop it
 *
 * With XRV_DEMO_RUNNING=1, --screenshots uses the demo already running (e.g. while changing this script).
 *
 * Its data is made up again on every start, in docker/demo-data/ (never your docker/homebridge/). The screenshots need
 * Google Chrome or Chromium (set CHROME to its path if it isn't found).
 */
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const DOCKER_DIR = dirname(fileURLToPath(import.meta.url));
const ROOT = dirname(DOCKER_DIR);
const DATA = join(DOCKER_DIR, "demo-data");
const COMPOSE_FILE = join(DOCKER_DIR, "demo.compose.yml");
const URL_BASE = "http://localhost:8583";
const USER = { username: "demo", password: "demo-password" };
const SCREENSHOTS = join(ROOT, "images", "settings");

/** The demo's Homebridge config: the vacuums the made-up accounts have, one of each kind */
const CONFIG = {
  bridge: {
    name: "Homebridge Demo",
    username: "0E:11:22:33:44:55",
    port: 51999,
    pin: "031-45-154",
    // Only its settings page runs: the plugin doesn't try to reach the made-up vacuums
    disabledPlugins: ["homebridge-xiaomi-roborock-vacuum"],
  },
  platforms: [
    { platform: "config", name: "Config", port: 8581, lightingMode: "auto" },
    {
      platform: "XiaomiRoborockVacuum",
      cloud: { enabled: true },
      roborock: { enabled: true },
      devices: [
        {
          name: "Living room vacuum",
          did: "100000001",
          ip: "192.0.2.20",
          token: "0123456789abcdef0123456789abcdef",
          serviceType: "vacuum",
        },
        { name: "Kitchen robot", duid: "demoDuid0001", serviceType: "vacuum" },
      ],
    },
  ],
};

/** `docker compose`, or the standalone `docker-compose` */
function compose(...args) {
  const plugin = (() => {
    try {
      execFileSync("docker", ["compose", "version"], { stdio: "ignore" });
      return true;
    } catch {
      return false;
    }
  })();
  const [command, base] = plugin
    ? ["docker", ["compose"]]
    : ["docker-compose", []];
  execFileSync(command, [...base, "-f", COMPOSE_FILE, ...args], {
    stdio: "inherit",
  });
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(check, what, timeoutMs = 180_000) {
  const end = Date.now() + timeoutMs;
  let last;
  while (Date.now() < end) {
    try {
      const value = await check();
      if (value) return value;
    } catch (err) {
      // Not yet
      last = err;
    }
    await sleep(1000);
  }
  throw new Error(
    `Timed out waiting for ${what}${last ? ` (${last.message})` : ""}`
  );
}

async function start() {
  compose("down");
  rmSync(DATA, { recursive: true, force: true });
  mkdirSync(DATA, { recursive: true });
  writeFileSync(join(DATA, "config.json"), JSON.stringify(CONFIG, null, 2));
  compose("up", "-d", "--build");
  await waitFor(async () => (await fetch(URL_BASE)).ok, "Homebridge's UI");
  // The UI's admin user (the setup wizard's first step)
  await waitFor(async () => {
    const res = await fetch(`${URL_BASE}/api/setup-wizard/create-first-user`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Demo", admin: true, ...USER }),
    });
    return res.ok;
  }, "the UI's first user");
}

/** A minimal Chrome DevTools Protocol client */
async function openChrome() {
  const candidates = [
    process.env.CHROME,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "google-chrome",
    "chromium",
    "chromium-browser",
  ].filter(Boolean);
  const binary = candidates.find(
    (path) =>
      existsSync(path) ||
      (() => {
        try {
          execFileSync("which", [path], { stdio: "ignore" });
          return true;
        } catch {
          return false;
        }
      })()
  );
  if (!binary) throw new Error("Chrome not found: set CHROME to its path.");
  const port = 9300 + Math.floor(Math.random() * 600);
  const profile = join(tmpdir(), `xrv-demo-chrome-${port}`);
  const chrome = spawn(
    binary,
    [
      "--headless=new",
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profile}`,
      "--window-size=1200,2000",
      "--hide-scrollbars",
      "about:blank",
    ],
    { stdio: "ignore" }
  );
  const targets = await waitFor(
    async () => (await fetch(`http://127.0.0.1:${port}/json`)).json(),
    "Chrome"
  );
  const ws = new WebSocket(
    targets.find((t) => t.type === "page").webSocketDebuggerUrl
  );
  await new Promise((resolve) => (ws.onopen = resolve));
  let id = 0;
  const pending = new Map();
  ws.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    const handler = pending.get(message.id);
    if (typeof handler !== "function") return; // CDP event, not a reply
    pending.delete(message.id);
    handler(message);
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      pending.set(++id, (message) =>
        message.error
          ? reject(new Error(`${method}: ${message.error.message}`))
          : resolve(message.result)
      );
      ws.send(JSON.stringify({ id, method, params }));
    });
  /** Evaluates an expression (in the page, or with `frame()` in the settings page's iframe) */
  const evaluate = async (expression) => {
    const { result, exceptionDetails } = await send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (exceptionDetails) {
      throw new Error(exceptionDetails.exception?.description ?? expression);
    }
    return result.value;
  };
  const close = async () => {
    ws.close();
    const exited = new Promise((resolve) => chrome.once("exit", resolve));
    chrome.kill();
    await exited;
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  };
  return { send, evaluate, close };
}

/** In the settings page (the plugin's iframe) */
const inFrame = (body) =>
  `(async () => { const d = document.querySelector("iframe").contentDocument; const $ = (id) => d.getElementById(id); ${body} })()`;

async function screenshots() {
  const { send, evaluate, close } = await openChrome();
  try {
    await send("Page.enable");
    mkdirSync(SCREENSHOTS, { recursive: true });
    // Logged in from the page itself (the UI refuses a token it didn't get), and it keeps the token
    await send("Page.navigate", { url: `${URL_BASE}/login` });
    await waitFor(
      () =>
        evaluate(
          `fetch("/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: ${JSON.stringify(JSON.stringify(USER))} })
            .then((res) => res.json())
            .then(({ access_token }) => { localStorage.setItem("access_token", access_token); return !!access_token; })`
        ),
      "the login"
    );

    for (const theme of ["light", "dark"]) {
      await send("Emulation.setEmulatedMedia", {
        features: [{ name: "prefers-color-scheme", value: theme }],
      });
      await send("Page.navigate", { url: `${URL_BASE}/plugins` });
      await waitFor(
        () =>
          evaluate(
            `!![...document.querySelectorAll("button,a")].find((b) => b.textContent.trim() === "Plugin Config")`
          ),
        "the plugins page"
      );
      await evaluate(
        `[...document.querySelectorAll("button,a")].find((b) => b.textContent.trim() === "Plugin Config").click()`
      );
      await waitFor(
        () =>
          evaluate(
            inFrame(
              `return !!$("load-devices") && !$("cloud-status").textContent.includes("…")`
            )
          ),
        "the settings page"
      );
      await sleep(2000);

      // 1. The accounts, with their vacuums
      await evaluate(
        inFrame(
          `$("load-devices").click(); $("roborock-load-devices").click();`
        )
      );
      await waitFor(
        () =>
          evaluate(
            inFrame(
              `return !$("devices-table").hidden && !$("roborock-devices-table").hidden`
            )
          ),
        "the vacuums of the accounts"
      );
      await shoot(
        send,
        evaluate,
        `accounts-${theme}`,
        inFrame(
          `return [d.querySelector(".xrv-section"), $("roborock-devices-card")]`
        )
      );

      // 2. The map helper, with the rooms of the living room vacuum
      await evaluate(
        inFrame(
          `const s = $("map-device"); s.selectedIndex = [...s.options].findIndex((o) => o.textContent.includes("Living room")); s.dispatchEvent(new Event("change")); $("load-map").click();`
        )
      );
      await waitFor(
        () => evaluate(inFrame(`return !$("map-tools").hidden`)),
        "the map"
      );
      await sleep(500);
      await shoot(
        send,
        evaluate,
        `map-${theme}`,
        inFrame(`return [$("map-card"), $("map-card")]`)
      );

      // 3. Check a vacuum
      await evaluate(
        inFrame(
          `const s = $("check-device"); s.selectedIndex = [...s.options].findIndex((o) => o.textContent.includes("Living room")); s.dispatchEvent(new Event("change")); $("run-check").click();`
        )
      );
      await waitFor(
        () => evaluate(inFrame(`return !$("check-report-tools").hidden`)),
        "the check"
      );
      await shoot(
        send,
        evaluate,
        `check-${theme}`,
        inFrame(`return [$("check-card"), $("check-card")]`)
      );

      // 4. A vacuum's settings: its connection, and its sections
      await shoot(
        send,
        evaluate,
        `vacuum-${theme}`,
        `(() => { const title = [...document.querySelectorAll("legend, .legend, h3, h4, h5")].find((e) => e.textContent.trim() === "Living room vacuum"); const fieldset = title.closest("fieldset"); const sections = [...fieldset.querySelectorAll("legend, .legend, h3, h4, h5")].filter((e) => e.textContent.trim() === "Logging"); return [title, sections.at(-1) ?? fieldset]; })()`,
        false
      );
    }
  } catch (err) {
    // Where it got stuck
    const file = join(tmpdir(), "xrv-demo-failure.png");
    const { data } = await send("Page.captureScreenshot", { format: "png" });
    writeFileSync(file, Buffer.from(data, "base64"));
    console.error(`At ${await evaluate("location.href")}: see ${file}`);
    throw err;
  } finally {
    await close();
  }
}

/**
 * Saves a screenshot from the top of an element to the bottom of another.
 *
 * @param send CDP
 * @param evaluate CDP
 * @param name The file name (without `.png`)
 * @param elements An expression that returns [first, last]
 * @param inIframe Whether they're in the settings page's iframe
 */
async function shoot(send, evaluate, name, elements, inIframe = true) {
  const rect = await evaluate(`(async () => {
    const [first, last] = await ${elements};
    first.scrollIntoView({ block: "start" });
    await new Promise((r) => setTimeout(r, 300));
    const offset = ${inIframe} ? document.querySelector("iframe").getBoundingClientRect() : { x: 0, y: 0 };
    const a = first.getBoundingClientRect(), b = last.getBoundingClientRect();
    const x = Math.min(a.x, b.x), right = Math.max(a.right, b.right);
    return { x: x + offset.x - 8, y: a.y + offset.y - 8, width: right - x + 16, height: b.bottom - a.y + 16 };
  })()`);
  const { data } = await send("Page.captureScreenshot", {
    format: "png",
    clip: { ...rect, scale: 1 },
  });
  const file = join(SCREENSHOTS, `${name}.png`);
  writeFileSync(file, Buffer.from(data, "base64"));
  console.log(`Saved ${file}`);
}

const [mode] = process.argv.slice(2);
if (mode === "--down") {
  compose("down");
} else if (mode === "--screenshots" && process.env.XRV_DEMO_RUNNING) {
  // Against the demo already running (`node docker/demo.mjs`), e.g. while changing this script
  await screenshots();
} else {
  await start();
  if (mode === "--screenshots") {
    try {
      await screenshots();
    } finally {
      compose("down");
    }
  } else {
    console.log(
      `\nThe demo is running: ${URL_BASE} (user "${USER.username}", password "${USER.password}").` +
        `\nPlugins → Xiaomi Roborock Vacuum → Settings. Stop it with: node docker/demo.mjs --down`
    );
  }
}
