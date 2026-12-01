/**
 * The compatibility check of the settings page: connects to a configured vacuum and tells what the plugin will make of
 * it (its model's support, whether its current fan speed and water level are in the plugin's tables), with a report to
 * paste in an issue.
 */
import type { ModelSupportLevel, VacuumMode } from "node-miio";

import { findSpeedModes } from "../utils/find_speed_modes.js";
import { getPluginVersion } from "../utils/unknown_state.js";

/** What the check uses from a connected vacuum (node-miio's devices have it all; each part is optional) */
export interface CheckDevice {
  miioModel?: string;
  getDeviceInfo?: () => Promise<{ fw_ver?: string }>;
  call?: (method: string, params: unknown[]) => Promise<unknown>;
  property?: (name: string) => unknown;
  fanSpeeds?: () => Promise<VacuumMode[]>;
  waterBoxModes?: () => Promise<VacuumMode[]>;
}

/** The current value of a setting, and its name in the plugin's table (`undefined`: not in it) */
export interface CheckedMode {
  value?: number;
  name?: string;
}

export interface CheckResult {
  model: string;
  firmware?: string;
  support?: { level: ModelSupportLevel; docs?: string };
  state?: string;
  battery?: number;
  fan: CheckedMode;
  /** `undefined`: the model has no water levels */
  water?: CheckedMode;
  /** What to paste in an issue: no token, IP, serial number or MAC */
  report: string;
}

/** Keys that identify the robot or the network: they're left out of the report */
const PRIVATE_KEY =
  /^(token|mac|ip|localip|local_ip|ssid|bssid|sn|serial|serial_number|did|duid|key|local_key|localkey)$/i;

/**
 * @param value A response of the robot
 * @returns The same, without the keys that identify the robot or the network (at any depth)
 */
export function scrub(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(scrub);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => !PRIVATE_KEY.test(key))
        .map(([key, nested]) => [key, scrub(nested)])
    );
  }
  return value;
}

function asNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

function checkedMode(
  value: number | undefined,
  modes: Array<{ miLevel: number; name: string }>
): CheckedMode {
  return { value, name: modes.find((mode) => mode.miLevel === value)?.name };
}

/**
 * The Roborock status (`get_status`), if the robot answers it (MIoT vacuums don't).
 *
 * @param device The vacuum
 * @returns The status, scrubbed
 */
async function rawStatus(device: CheckDevice): Promise<unknown> {
  if (!device.call) return undefined;
  try {
    const response = await device.call("get_status", []);
    return scrub(Array.isArray(response) ? response[0] : response);
  } catch {
    return undefined;
  }
}

function describe(mode: CheckedMode): string {
  if (mode.value === undefined) return "unknown";
  return mode.name
    ? `${mode.value} (${mode.name})`
    : `${mode.value} (not in the plugin's table)`;
}

/**
 * Checks a connected vacuum.
 *
 * @param device The vacuum
 * @param support How well its model is supported (`undefined` if unknown)
 * @returns What the plugin makes of it
 */
export async function checkDevice(
  device: CheckDevice,
  support: (model: string) => Promise<CheckResult["support"]>
): Promise<CheckResult> {
  const model = device.miioModel || "unknown";
  const [firmware, fanSpeeds, waterBoxModes, raw, modelSupport] =
    await Promise.all([
      device.getDeviceInfo?.().then(
        (info) => info.fw_ver,
        () => undefined
      ),
      device.fanSpeeds?.().catch(() => []) ?? [],
      device.waterBoxModes?.().catch(() => []) ?? [],
      rawStatus(device),
      support(model).catch(() => undefined),
    ]);
  // The same tables as the plugin's
  const modes = findSpeedModes(model, firmware, { fanSpeeds, waterBoxModes });
  const property = (name: string) => device.property?.(name);

  const result: Omit<CheckResult, "report"> = {
    model,
    firmware,
    support: modelSupport,
    state:
      typeof property("state") === "string"
        ? (property("state") as string)
        : undefined,
    battery: asNumber(property("batteryLevel")),
    fan: checkedMode(asNumber(property("fanSpeed")), modes.speed),
    water: modes.waterspeed
      ? checkedMode(asNumber(property("waterBoxMode")), modes.waterspeed)
      : undefined,
  };
  return { ...result, report: renderReport(result, raw) };
}

/**
 * @param result The check
 * @param raw The robot's status, scrubbed
 * @returns The report, in the sections of the "New model or feature" issue form
 */
function renderReport(
  result: Omit<CheckResult, "report">,
  raw: unknown
): string {
  const lines = [
    "### Model",
    result.model,
    "",
    "### Firmware version",
    result.firmware ?? "unknown",
    "",
    "### Compatibility check",
    `- Plugin: homebridge-xiaomi-roborock-vacuum ${getPluginVersion() || "unknown"}`,
    `- Support: ${result.support?.level ?? "unknown"}`,
    `- State: ${result.state ?? "unknown"}, battery ${result.battery ?? "unknown"}%`,
    `- Fan speed: ${describe(result.fan)}`,
    `- Water level: ${result.water ? describe(result.water) : "none"}`,
  ];
  if (raw !== undefined) {
    // Folded: it's long, and only needed to look into a problem
    lines.push(
      "",
      "<details><summary>Raw status</summary>",
      "",
      "```json",
      JSON.stringify(raw, null, 2),
      "```",
      "",
      "</details>"
    );
  }
  return lines.join("\n");
}
