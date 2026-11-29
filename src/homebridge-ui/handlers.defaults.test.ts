import { describe, test, expect, vi } from "vitest";

/**
 * The handlers with their default dependencies (node-miio, mocked here): the other tests replace them.
 */
// The mocks are hoisted with vi.mock: they must be defined before node-miio is imported
const { session, home, map, login, api, mqtt, robot, nodeMiio } = vi.hoisted(
  () => {
    const session = {
      email: "me@example.com",
      baseUrl: "https://euiot.roborock.com",
      clientId: "c",
      userData: {
        token: "t",
        rriot: {
          u: "u",
          s: "s",
          h: "h",
          k: "k",
          r: { r: "EU", a: "a", m: "m" },
        },
      },
    };
    const home = {
      id: 1,
      name: "Home",
      products: [{ id: "p1", name: "Saros 20", model: "roborock.vacuum.a296" }],
      devices: [
        {
          duid: "duid-1",
          name: "Saros 20 Neo",
          localKey: "key",
          productId: "p1",
          pv: "1.0",
        },
      ],
      receivedDevices: [],
      rooms: [{ id: 50638987, name: "Lavadero" }],
    };
    const map = {
      image: {
        top: 0,
        left: 0,
        width: 1,
        height: 1,
        pixels: new Uint8Array([0]),
      },
      rooms: [{ id: 10 }, { id: 11 }],
    };

    const login = {
      state: {
        email: "me@example.com",
        baseUrl: "https://euiot.roborock.com",
        clientId: "c",
      },
      requestCode: vi.fn(async () => undefined),
      loginWithCode: vi.fn(async () => session),
    };
    const api = {
      getMap: vi.fn(async () => map),
      call: vi.fn(async () => [
        [10, "50638987"],
        [11, "unknown"],
      ]),
      close: vi.fn(),
    };
    const mqtt = { close: vi.fn(async () => undefined) };
    /** A robot of the Roborock account, connected */
    const robot = {
      miioModel: "roborock.vacuum.a296",
      getDeviceInfo: vi.fn(async () => ({ fw_ver: "02.15.84" })),
      call: vi.fn(async () => [{ state: 8, fan_power: 102 }]),
      property: vi.fn((name: string) =>
        name === "state" ? "charging" : undefined
      ),
      fanSpeeds: vi.fn(async () => []),
      waterBoxModes: vi.fn(async () => []),
      destroy: vi.fn(),
    };
    const nodeMiio = {
      loadRoborockSession: vi.fn(async () => session),
      saveRoborockSession: vi.fn(async () => undefined),
      deleteRoborockSession: vi.fn(async () => undefined),
      RoborockLogin: {
        start: vi.fn(async () => login),
        resume: vi.fn(() => login),
      },
      RoborockWebApi: vi.fn(function () {
        return {
          getHomeData: vi.fn(async () => home),
          getDevices: vi.fn(async () => [
            { duid: "duid-1", name: "Saros 20 Neo", protocolVersion: "1.0" },
            {
              duid: "duid-2",
              name: "S7 Max Ultra",
              model: "roborock.vacuum.a65",
              protocolVersion: "1.0",
            },
          ]),
        };
      }),
      RoborockMqttSession: vi.fn(function () {
        return mqtt;
      }),
      RoborockDeviceApi: vi.fn(function () {
        return api;
      }),
      roborockDevice: vi.fn(async () => robot),
    };
    return { session, home, map, login, api, mqtt, robot, nodeMiio };
  }
);
vi.mock("node-miio", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  ...nodeMiio,
}));

import { createHandlers } from "./handlers.js";

describe("handlers with their default dependencies", () => {
  const handlers = createHandlers(vi.fn());

  test("the Roborock login, devices and logout go through node-miio", async () => {
    const { login: pending } = await handlers["/roborock/request-code"]({
      email: "me@example.com",
    });
    expect(nodeMiio.RoborockLogin.start).toHaveBeenCalledWith("me@example.com");
    await handlers["/roborock/login"]({
      email: "me@example.com",
      code: "1",
      login: pending,
    });
    expect(nodeMiio.RoborockLogin.resume).toHaveBeenCalledWith(login.state);
    expect(nodeMiio.saveRoborockSession).toHaveBeenCalledWith(
      session,
      undefined
    );
    await expect(handlers["/roborock/status"]({})).resolves.toStrictEqual({
      loggedIn: true,
      email: "me@example.com",
    });
    const devices = await handlers["/roborock/devices"]({});
    expect(devices).toMatchObject([
      // Without a model, its support is unknown
      { duid: "duid-1", supported: true, support: undefined },
      // node-miio's modelSupport() (not mocked): the a65 has its own speeds
      {
        duid: "duid-2",
        supported: true,
        support: {
          level: "known",
          docs: expect.stringContaining("#roborockvacuuma65--"),
        },
      },
    ]);
    await handlers["/roborock/logout"]({});
    expect(nodeMiio.deleteRoborockSession).toHaveBeenCalled();
  });

  test("the map of a Roborock-app vacuum: over MQTT, with its rooms named from the account", async () => {
    const response = await handlers["/map"]({
      duid: "duid-1",
      ip: "192.168.86.26",
    });
    expect(nodeMiio.RoborockDeviceApi).toHaveBeenCalledWith(
      expect.objectContaining({
        duid: "duid-1",
        localKey: "key",
        model: "roborock.vacuum.a296",
        address: "192.168.86.26",
        mqtt,
      })
    );
    expect(response.rooms).toStrictEqual([
      { id: 10, name: "Lavadero" },
      { id: 11, name: undefined },
    ]);
    // The connections are closed
    expect(api.close).toHaveBeenCalled();
    expect(mqtt.close).toHaveBeenCalled();
  });

  test("without the room mapping, the map still shows (rooms unnamed)", async () => {
    api.call.mockRejectedValueOnce(new Error("timeout"));
    const response = await handlers["/map"]({ duid: "duid-1" });
    expect(response.rooms).toStrictEqual([
      { id: 10, name: undefined },
      { id: 11, name: undefined },
    ]);
  });

  test("the compatibility check of a Roborock-app robot: over the account's connection", async () => {
    const result = await handlers["/check"]({
      duid: "duid-1",
      ip: "192.168.86.26",
    });
    expect(nodeMiio.roborockDevice).toHaveBeenCalledWith(
      expect.objectContaining({ duid: "duid-1", address: "192.168.86.26" })
    );
    expect(result).toMatchObject({
      model: "roborock.vacuum.a296",
      firmware: "02.15.84",
      state: "charging",
      support: { level: "known" },
    });
    expect(result.report).toContain('"fan_power": 102');
    // The robot and the account's connection are closed
    expect(robot.destroy).toHaveBeenCalled();
    expect(mqtt.close).toHaveBeenCalled();
  });

  test("a vacuum that isn't in the Roborock account", async () => {
    await expect(handlers["/map"]({ duid: "nope" })).rejects.toThrow(
      "This vacuum is not in your Roborock account."
    );
  });
});
