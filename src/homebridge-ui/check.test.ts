import { describe, test, expect, vi } from "vitest";

import { checkDevice, scrub, type CheckDevice } from "./check.js";

/** An S7 Max Ultra (a65): its own table in node-miio (Turbo = 103, Medium = 202) */
function a65(overrides: Partial<CheckDevice> = {}): CheckDevice {
  const properties: Record<string, unknown> = {
    state: "charging",
    batteryLevel: 100,
    fanSpeed: 103,
    waterBoxMode: 202,
  };
  return {
    miioModel: "roborock.vacuum.a65",
    getDeviceInfo: vi.fn(async () => ({ fw_ver: "4.3.9_2680" })),
    call: vi.fn(async () => [
      { state: 8, battery: 100, fan_power: 103, token: "secret", mac: "aa" },
    ]),
    property: vi.fn((name: string) => properties[name]),
    ...overrides,
  };
}

const known = vi.fn(async () => ({ level: "known" as const, docs: "#a65" }));

describe("checkDevice", () => {
  test("a supported model: its current fan speed and water level are in the plugin's tables", async () => {
    const result = await checkDevice(a65(), known);
    expect(result).toMatchObject({
      model: "roborock.vacuum.a65",
      firmware: "4.3.9_2680",
      support: { level: "known", docs: "#a65" },
      state: "charging",
      battery: 100,
      fan: { value: 103, name: "Turbo" },
      water: { value: 202, name: "Medium" },
    });
    expect(known).toHaveBeenCalledWith("roborock.vacuum.a65");
  });

  test("the report: the issue form's sections, without private data", async () => {
    const { report } = await checkDevice(a65(), known);
    expect(report).toContain("### Model\nroborock.vacuum.a65");
    expect(report).toContain("### Firmware version\n4.3.9_2680");
    expect(report).toContain("- Support: known");
    expect(report).toContain("- Fan speed: 103 (Turbo)");
    expect(report).toContain("- Water level: 202 (Medium)");
    expect(report).toMatch(/- Plugin: homebridge-xiaomi-roborock-vacuum \S+/);
    expect(report).toContain('"fan_power": 103');
    // The raw status is folded
    expect(report).toMatch(
      /<details><summary>Raw status<\/summary>\n\n```json\n[\s\S]+\n```\n\n<\/details>$/
    );
    expect(report).not.toContain("secret");
    expect(report).not.toContain('"mac"');
  });

  test("a value that isn't in the plugin's table is flagged", async () => {
    const device = a65({
      property: (name) => (name === "fanSpeed" ? 110 : undefined),
    });
    const result = await checkDevice(device, known);
    expect(result.fan).toStrictEqual({ value: 110, name: undefined });
    expect(result.report).toContain(
      "- Fan speed: 110 (not in the plugin's table)"
    );
  });

  test("a MIoT vacuum: the modes it reports, and no Roborock status", async () => {
    const device: CheckDevice = {
      miioModel: "dreame.vacuum.p2008",
      call: vi.fn(async () => {
        throw new Error("unknown method");
      }),
      property: (name) => (name === "fanSpeed" ? 2 : undefined),
      fanSpeeds: async () => [
        { value: 1, name: "Silent" },
        { value: 2, name: "Standard" },
      ],
      waterBoxModes: async () => [],
    };
    const result = await checkDevice(device, async () => ({ level: "miot" }));
    expect(result.fan).toStrictEqual({ value: 2, name: "Standard" });
    expect(result.water).toBeUndefined();
    expect(result.report).toContain("- Water level: none");
    expect(result.report).not.toContain("Raw status");
  });

  test("what can't be read is unknown, and the check still answers", async () => {
    const result = await checkDevice(
      {
        getDeviceInfo: async () => {
          throw new Error("timeout");
        },
        fanSpeeds: async () => {
          throw new Error("timeout");
        },
        waterBoxModes: async () => {
          throw new Error("timeout");
        },
      },
      async () => {
        throw new Error("offline");
      }
    );
    expect(result).toMatchObject({
      model: "unknown",
      firmware: undefined,
      support: undefined,
      fan: { value: undefined },
    });
    expect(result.report).toContain("### Firmware version\nunknown");
    expect(result.report).toContain("- Fan speed: unknown");
  });
});

describe("scrub", () => {
  test("removes the keys that identify the robot or the network, at any depth", () => {
    expect(
      scrub([
        { a: 1, token: "t", nested: { localIp: "10.0.0.2", sn: "x", b: [2] } },
      ])
    ).toStrictEqual([{ a: 1, nested: { b: [2] } }]);
  });
});
