import * as miio from "node-miio";
import { describe, test, expect, vi } from "vitest";

import { demoDeps } from "./demo.js";
import {
  createDemoDeps,
  demoMap,
  DEMO_ROBOROCK_DEVICES,
  DEMO_XIAOMI_DEVICES,
} from "./demo_deps.js";
import { createHandlers } from "./handlers.js";

/** The handlers in demo mode (the MIoT model's support needs its spec: no network in the tests) */
function demo(push = vi.fn()) {
  return createHandlers(push, {
    ...createDemoDeps(),
    modelSupport: async (model) =>
      model.startsWith("dreame.")
        ? { level: "miot" }
        : miio.modelSupport(model),
  });
}

const livingRoom = {
  did: "100000001",
  ip: "192.0.2.20",
  token: DEMO_XIAOMI_DEVICES[0].token,
};

describe("demoDeps", () => {
  test("only with XRV_UI_DEMO", async () => {
    await expect(demoDeps({})).resolves.toBeUndefined();
    await expect(demoDeps({ XRV_UI_DEMO: "0" })).resolves.toBeUndefined();
    const deps = await demoDeps({ XRV_UI_DEMO: "1" });
    await expect(deps?.loadSession()).resolves.toMatchObject({
      userId: "demo",
    });
    // The real level of a model (Roborock models need no spec)
    await expect(
      deps?.modelSupport("roborock.vacuum.a15")
    ).resolves.toStrictEqual({ level: "known" });
  });
});

describe("demo mode", () => {
  test("both accounts are logged in, with their vacuums", async () => {
    const handlers = demo();
    await expect(handlers["/cloud/status"]({})).resolves.toStrictEqual({
      loggedIn: true,
      userId: "demo",
    });
    await expect(handlers["/roborock/status"]({})).resolves.toStrictEqual({
      loggedIn: true,
      email: "demo@example.com",
    });
    const xiaomi = await handlers["/cloud/devices"]({});
    expect(xiaomi.map(({ name, support }) => [name, support?.level])).toEqual([
      ["Living room vacuum", "known"],
      ["Bedroom vacuum", "miot"],
      ["Old vacuum", "known"],
    ]);
    const roborock = await handlers["/roborock/devices"]({});
    expect(
      roborock.map(({ name, supported, support }) => [
        name,
        supported,
        support?.level,
      ])
    ).toEqual([
      ["Kitchen robot", true, "known"],
      ["Office robot", true, "brand"],
    ]);
  });

  test("the map: five named rooms, the dock and the robot", async () => {
    const handlers = demo();
    for (const request of [livingRoom, { duid: "demoDuid0001" }]) {
      const map = await handlers["/map"](request);
      expect(map.rooms).toEqual([
        { id: 16, name: "Living room" },
        { id: 17, name: "Kitchen" },
        { id: 18, name: "Bedroom" },
        { id: 19, name: "Hallway" },
        { id: 20, name: "Bathroom" },
      ]);
      expect(map.charger).toBeDefined();
      expect(map.robot).toBeDefined();
    }
  });

  test("the map's pixels are its rooms, with walls and doors between them", () => {
    const { image, rooms, charger, robot } = demoMap();
    const at = (x: number, y: number) =>
      miio.roomOfPixel(image!.pixels[x + image!.width * y]);
    expect(at(40, 30)).toBe(16);
    expect(at(125, 30)).toBe(17);
    expect(image!.pixels[94 + image!.width * 10]).toBe(miio.PIXEL.WALL);
    // A door between the living room and the kitchen
    expect([at(94, 25), at(95, 25)]).toEqual([16, 17]);
    expect(miio.roomAt(demoMap(), robot!)).toBe(17);
    expect(miio.roomAt(demoMap(), charger!)).toBe(16);
    expect(rooms).toHaveLength(5);
  });

  test("checking a vacuum: a docked robot, with its speeds in the plugin's tables", async () => {
    const handlers = demo();
    const xiaomi = await handlers["/check"](livingRoom);
    expect(xiaomi).toMatchObject({
      model: "roborock.vacuum.a15",
      support: { level: "known" },
      state: "charging",
      battery: 100,
      fan: { value: 102 },
    });
    expect(xiaomi.fan.name).toBeDefined();
    const roborock = await handlers["/check"]({ duid: "demoDuid0001" });
    expect(roborock.model).toBe("roborock.vacuum.a65");
    await expect(
      handlers["/check"]({ ip: "192.0.2.22", token: "x" })
    ).rejects.toThrow("this vacuum is off");
    await expect(handlers["/check"]({ duid: "nope" })).rejects.toThrow(
      "not in your Roborock account"
    );
  });

  test("scenes, routines and maps", async () => {
    const handlers = demo();
    await expect(handlers["/scenes"](livingRoom)).resolves.toMatchObject({
      source: "xiaomi",
      scenes: [{ name: "Leaving home" }, { name: "Quick clean" }],
    });
    await expect(
      handlers["/scenes"]({ duid: DEMO_ROBOROCK_DEVICES[0].duid })
    ).resolves.toMatchObject({
      source: "roborock",
      scenes: [{ name: "After dinner" }, { name: "Mop the kitchen" }],
    });
    await expect(handlers["/maps"](livingRoom)).resolves.toStrictEqual({
      floors: [
        { id: 0, name: "Ground floor" },
        { id: 1, name: "First floor" },
      ],
      backups: [],
    });
  });

  test("logging out and in again, in memory", async () => {
    vi.useFakeTimers();
    try {
      const push = vi.fn();
      const handlers = demo(push);
      await handlers["/cloud/logout"]({});
      await handlers["/roborock/logout"]({});
      await expect(handlers["/cloud/status"]({})).resolves.toMatchObject({
        loggedIn: false,
      });
      await expect(handlers["/roborock/devices"]({})).rejects.toThrow("Log in");

      const qr = await handlers["/cloud/login-qr"]({});
      expect(qr.imageUrl).toMatch(/^data:image\/svg\+xml,/);
      await vi.advanceTimersByTimeAsync(3000);
      expect(push).toHaveBeenCalledWith("cloud-login", { ok: true });
      await expect(handlers["/cloud/status"]({})).resolves.toMatchObject({
        loggedIn: true,
      });

      const email = "someone@example.com";
      const { login } = await handlers["/roborock/request-code"]({ email });
      await expect(
        handlers["/roborock/login"]({ email, code: "123456", login })
      ).resolves.toStrictEqual({ loggedIn: true, email });
    } finally {
      vi.useRealTimers();
    }
  });

  test("the map file of the Xiaomi Cloud isn't used", async () => {
    const cloud = createDemoDeps().createCloud({
      userId: "demo",
      ssecurity: "",
      serviceToken: "",
    });
    await expect(cloud.getMapFileUrl("de", "map")).rejects.toThrow("Demo");
    await expect(cloud.download("url")).rejects.toThrow("Demo");
  });
});
