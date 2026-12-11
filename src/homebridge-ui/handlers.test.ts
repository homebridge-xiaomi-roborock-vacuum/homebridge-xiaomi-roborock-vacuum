import { describe, test, expect, vi } from "vitest";

import { SPEEDS_DOC_URL } from "../docs/speeds_doc.js";

import { createHandlers, type HandlerDeps } from "./handlers.js";

const session = { userId: "1", ssecurity: "s", serviceToken: "t" };
const flush = () => new Promise(setImmediate);

function setup(options: { session?: typeof session } = { session }) {
  const push = vi.fn();
  const cloud = {
    session,
    getDevices: vi.fn().mockResolvedValue([
      {
        did: "1",
        name: "Robot",
        model: "roborock.vacuum.s5",
        token: "ABC",
        localip: "10.0.0.2",
        server: "de",
        isOnline: true,
      },
      { did: "2", name: "Lamp", model: "yeelink.light.x", token: "zzz" },
    ]),
    getMapFileUrl: vi.fn(),
    download: vi.fn(),
    getRooms: vi.fn().mockResolvedValue([]),
    getScenes: vi.fn().mockResolvedValue([
      {
        id: "2075222181387190272",
        name: "Kitchen then bathroom",
        enabled: true,
        homeId: "749",
        dids: ["1"],
      },
    ]),
  };
  const device = {
    getCloudMap: vi.fn().mockResolvedValue({
      image: {
        top: 10,
        left: 20,
        width: 2,
        height: 1,
        pixels: new Uint8Array([(16 << 3) | 7, 1]),
      },
      rooms: [{ id: 16 }, { id: 17 }],
      robot: { x: 1000, y: 600 },
      charger: { x: 1050, y: 600 },
    }),
    getRoomMap: vi.fn().mockResolvedValue([
      ["16", "Kitchen"],
      ["17", "12345678"], // Not a name (some models)
    ]),
    destroy: vi.fn(),
  };
  const deps = {
    loadSession: vi.fn().mockResolvedValue(options.session),
    saveSession: vi.fn(),
    deleteSession: vi.fn(),
    createCloud: vi.fn(() => cloud),
    loginWithQrCode: vi.fn(),
    connect: vi.fn().mockResolvedValue(device),
    modelSupport: vi.fn().mockResolvedValue({ level: "known" }),
  };
  const handlers = createHandlers(push, deps as unknown as HandlerDeps);
  return { push, cloud, device, deps, handlers };
}

describe("custom UI handlers", () => {
  test("/cloud/status", async () => {
    await expect(
      setup().handlers["/cloud/status"]({ sessionFile: "/s.json" })
    ).resolves.toStrictEqual({ loggedIn: true, userId: "1" });
    await expect(
      setup({}).handlers["/cloud/status"]({})
    ).resolves.toStrictEqual({ loggedIn: false, userId: undefined });
  });

  test("/cloud/login-qr returns the QR code, and pushes the result once scanned", async () => {
    const { handlers, deps, push, cloud } = setup();
    let finish: (value: unknown) => void = () => {};
    deps.loginWithQrCode.mockImplementation(
      (onQrCode: (qr: unknown) => void) => {
        onQrCode({ imageUrl: "img", loginUrl: "url", timeoutMs: 1 });
        return new Promise((resolve) => (finish = resolve));
      }
    );
    await expect(
      handlers["/cloud/login-qr"]({ sessionFile: "/s.json" })
    ).resolves.toMatchObject({ imageUrl: "img", loginUrl: "url" });
    expect(push).not.toHaveBeenCalled();
    finish(cloud);
    await flush();
    expect(deps.saveSession).toHaveBeenCalledWith(session, "/s.json");
    expect(push).toHaveBeenCalledWith("cloud-login", { ok: true });
  });

  test("/cloud/login-qr failures: before the QR code (rejects) and after it (pushed)", async () => {
    const before = setup();
    before.deps.loginWithQrCode.mockRejectedValue(new Error("offline"));
    await expect(before.handlers["/cloud/login-qr"]({})).rejects.toThrow(
      "offline"
    );

    const after = setup();
    after.deps.loginWithQrCode.mockImplementation(
      async (onQrCode: (qr: unknown) => void) => {
        onQrCode({ imageUrl: "img", loginUrl: "url", timeoutMs: 1 });
        throw new Error("The QR code expired");
      }
    );
    await after.handlers["/cloud/login-qr"]({});
    await flush();
    expect(after.push).toHaveBeenCalledWith("cloud-login", {
      ok: false,
      error: "The QR code expired",
    });
  });

  test("/cloud/logout", async () => {
    const { handlers, deps } = setup();
    await handlers["/cloud/logout"]({ sessionFile: "/s.json" });
    expect(deps.deleteSession).toHaveBeenCalledWith("/s.json");
  });

  test("/cloud/devices lists the vacuums only, with their tokens", async () => {
    const { handlers, cloud } = setup();
    await expect(
      handlers["/cloud/devices"]({ server: "de" })
    ).resolves.toStrictEqual([
      {
        did: "1",
        name: "Robot",
        model: "roborock.vacuum.s5",
        token: "ABC",
        ip: "10.0.0.2",
        server: "de",
        isOnline: true,
        support: {
          level: "known",
          docs: `${SPEEDS_DOC_URL}#roborockvacuums5--roborock-s5--s50--s55`,
        },
      },
    ]);
    expect(cloud.getDevices).toHaveBeenCalledWith({ servers: ["de"] });
    await expect(setup({}).handlers["/cloud/devices"]({})).rejects.toThrow(
      "Log in to the Xiaomi Cloud first."
    );
  });

  test("/cloud/devices: how well each model is supported", async () => {
    const { handlers, deps } = setup();
    deps.modelSupport.mockResolvedValueOnce({ level: "unsupported" });
    const [unsupported] = await handlers["/cloud/devices"]({});
    // No link to the speeds of a model that doesn't work
    expect(unsupported.support).toStrictEqual({ level: "unsupported" });

    // The list doesn't fail because of it (e.g. the spec can't be read)
    deps.modelSupport.mockRejectedValueOnce(new Error("offline"));
    const [unknown] = await handlers["/cloud/devices"]({});
    expect(unknown.support).toBeUndefined();
    expect(deps.modelSupport).toHaveBeenCalledWith("roborock.vacuum.s5");
  });

  test("/check: connects to the vacuum, checks it, and disconnects", async () => {
    const { handlers, deps, device } = setup();
    Object.assign(device, {
      miioModel: "roborock.vacuum.a65",
      property: vi.fn((name: string) =>
        name === "fanSpeed" ? 103 : undefined
      ),
    });
    const result = await handlers["/check"]({ ip: "10.0.0.9", token: "abc" });
    expect(deps.connect).toHaveBeenCalledWith("10.0.0.9", "abc");
    expect(deps.modelSupport).toHaveBeenCalledWith("roborock.vacuum.a65");
    expect(result).toMatchObject({
      model: "roborock.vacuum.a65",
      support: { level: "known" },
      fan: { value: 103, name: "Turbo" },
    });
    expect(device.destroy).toHaveBeenCalled();

    // A vacuum it can't reach: the error, for the page
    deps.connect.mockRejectedValueOnce(new Error("Could not connect"));
    await expect(
      handlers["/check"]({ ip: "10.0.0.9", token: "abc" })
    ).rejects.toThrow("Could not connect");
  });

  test("/map: the map, with the room names, from the robot's server", async () => {
    const { handlers, device, deps, cloud } = setup();
    const map = await handlers["/map"]({ ip: "10.0.0.9", token: "abc" });
    expect(deps.connect).toHaveBeenCalledWith("10.0.0.9", "abc");
    expect(device.getCloudMap).toHaveBeenCalledWith(cloud, "de"); // Found by token
    expect(map).toStrictEqual({
      image: { top: 10, left: 20, width: 2, height: 1, pixels: "hwE=" },
      rooms: [
        { id: 16, name: "Kitchen" },
        { id: 17, name: undefined },
      ],
      robot: { x: 1000, y: 600 },
      charger: { x: 1050, y: 600 },
    });
    expect(device.destroy).toHaveBeenCalled();

    // The device list is reused
    await handlers["/map"]({ ip: "10.0.0.2", token: "other" });
    expect(cloud.getDevices).toHaveBeenCalledTimes(1);
  });

  test("/map: the Xiaomi Home app names the rooms the robot gives by their ID", async () => {
    const { handlers, device, cloud } = setup();
    device.getRoomMap.mockResolvedValueOnce([
      [16, "990001105814"],
      [17, 990001105811],
    ]);
    cloud.getRooms.mockResolvedValueOnce([
      { id: "990001105814", name: "Cocina", homeId: "990" },
    ]);
    const map = await handlers["/map"]({ ip: "10.0.0.9", token: "abc" });
    expect(cloud.getRooms).toHaveBeenCalledWith("de");
    expect(map.rooms).toStrictEqual([
      { id: 16, name: "Cocina" },
      { id: 17, name: undefined },
    ]);

    // Without the Xiaomi Home rooms (e.g. an error), the IDs are left out as before
    device.getRoomMap.mockResolvedValueOnce([[16, "990001105814"]]);
    cloud.getRooms.mockRejectedValueOnce(new Error("network"));
    const fallback = await handlers["/map"]({ ip: "10.0.0.9", token: "abc" });
    expect(fallback.rooms[0]).toStrictEqual({ id: 16, name: undefined });
  });

  test("/map: a vacuum configured by its device ID is found in the account", async () => {
    const { handlers, deps, device, cloud } = setup();
    await handlers["/map"]({ did: "1", ip: "10.0.0.99", token: "old" });
    // The account knows where it is now
    expect(deps.connect).toHaveBeenCalledWith("10.0.0.2", "ABC");
    expect(device.getCloudMap).toHaveBeenCalledWith(cloud, "de");
  });

  test("/map errors", async () => {
    const { handlers, device } = setup();
    await expect(handlers["/map"]({ ip: "", token: "" })).rejects.toThrow(
      "needs a device ID, or an IP and a token"
    );
    await expect(handlers["/map"]({ did: "999" })).rejects.toThrow(
      "check its device ID"
    );
    await expect(
      handlers["/map"]({ ip: "10.9.9.9", token: "nope" })
    ).rejects.toThrow("not in your Xiaomi account");

    const notRoborock = setup();
    notRoborock.deps.connect.mockResolvedValue({ destroy: vi.fn() });
    await expect(
      notRoborock.handlers["/map"]({ ip: "10.0.0.2", token: "abc" })
    ).rejects.toThrow("Only Roborock vacuums");

    device.getCloudMap.mockRejectedValue(new Error("map failed"));
    await expect(
      handlers["/map"]({ ip: "10.0.0.2", token: "abc", server: "de" })
    ).rejects.toThrow("map failed");
    expect(device.destroy).toHaveBeenCalled();
  });

  describe("/scenes", () => {
    test("the manual scenes that use the robot, from its server", async () => {
      const { handlers, cloud } = setup();
      await expect(handlers["/scenes"]({ did: "1" })).resolves.toStrictEqual({
        source: "xiaomi",
        scenes: [
          {
            id: "2075222181387190272",
            name: "Kitchen then bathroom",
            enabled: true,
          },
        ],
      });
      expect(cloud.getScenes).toHaveBeenCalledWith("de", { did: "1" });
    });

    test("needs the robot in the account, and the login", async () => {
      const { handlers } = setup();
      await expect(handlers["/scenes"]({ ip: "10.0.0.9" })).rejects.toThrow(
        "The vacuum needs a device ID, or an IP and a token."
      );
      await expect(handlers["/scenes"]({ did: "404" })).rejects.toThrow(
        "This vacuum is not in your Xiaomi account (check its device ID)."
      );
      await expect(
        setup({}).handlers["/scenes"]({ ip: "10.0.0.2", token: "ABC" })
      ).rejects.toThrow("Log in to the Xiaomi Cloud first.");
    });
  });

  describe("/maps", () => {
    test("with an IP and a token: no cloud needed. Floors and backups (newest first, by date)", async () => {
      const { handlers, deps, device } = setup({});
      Object.assign(device, {
        getMaps: vi.fn().mockResolvedValue([]),
        getBackupMaps: vi.fn().mockResolvedValue([
          { id: 1, savedAt: new Date(1791368336000) },
          { id: 2, savedAt: new Date(1791189835000) },
        ]),
      });
      await expect(
        handlers["/maps"]({ ip: "10.0.0.9", token: "abc" })
      ).resolves.toStrictEqual({
        floors: [],
        backups: [
          { savedAt: "2026-10-07T10:18:56.000Z" },
          { savedAt: "2026-10-05T08:43:55.000Z" },
        ],
      });
      expect(deps.connect).toHaveBeenCalledWith("10.0.0.9", "abc");
      expect(deps.loadSession).not.toHaveBeenCalled();
      expect(device.destroy).toHaveBeenCalled();
    });

    test("with a device ID, the account knows its IP and token", async () => {
      const { handlers, deps, device } = setup();
      Object.assign(device, {
        getMaps: vi.fn().mockResolvedValue([{ id: 0, name: "Ground floor" }]),
        // A model without backups
        getBackupMaps: vi.fn().mockRejectedValue(new Error("unknown_method")),
      });
      await expect(handlers["/maps"]({ did: "1" })).resolves.toStrictEqual({
        floors: [{ id: 0, name: "Ground floor" }],
        backups: [],
      });
      expect(deps.connect).toHaveBeenCalledWith("10.0.0.2", "ABC");
    });

    test("models without maps, and missing details", async () => {
      const { handlers, device } = setup();
      await expect(
        handlers["/maps"]({ ip: "10.0.0.9", token: "abc" })
      ).resolves.toStrictEqual({ floors: [], backups: [] });
      expect(device.destroy).toHaveBeenCalled();
      await expect(handlers["/maps"]({ ip: "10.0.0.9" })).rejects.toThrow(
        "The vacuum needs a device ID, or an IP and a token."
      );
      await expect(handlers["/maps"]({ did: "404" })).rejects.toThrow(
        "This vacuum is not in your Xiaomi account (check its device ID)."
      );
      await expect(setup({}).handlers["/maps"]({ did: "1" })).rejects.toThrow(
        "Log in to the Xiaomi Cloud first."
      );
    });
  });
});

describe("Roborock app account", () => {
  const roborockSession = {
    email: "me@example.com",
    baseUrl: "https://euiot.roborock.com",
    clientId: "c",
    userData: {
      token: "t",
      rriot: { u: "u", s: "s", h: "h", k: "k", r: { r: "EU", a: "a", m: "m" } },
    },
  };

  const pending = {
    email: "Me@Example.com",
    baseUrl: "https://euiot.roborock.com",
    country: "ES",
    countryCode: "34",
    clientId: "c",
  };

  function setupRoborock(saved?: typeof roborockSession) {
    const login = {
      state: pending,
      requestCode: vi.fn().mockResolvedValue(undefined),
      loginWithCode: vi.fn().mockResolvedValue(roborockSession),
    };
    const deps = {
      modelSupport: vi.fn(async (model: string) => ({
        level: model === "roborock.vacuum.sc05" ? "brand" : "known",
      })),
      loadRoborockSession: vi.fn().mockResolvedValue(saved),
      saveRoborockSession: vi.fn(),
      deleteRoborockSession: vi.fn(),
      startRoborockLogin: vi.fn().mockResolvedValue(login),
      resumeRoborockLogin: vi.fn().mockReturnValue(login),
      getRoborockMap: vi.fn().mockResolvedValue({
        map: {
          image: {
            top: 10,
            left: 20,
            width: 2,
            height: 1,
            pixels: new Uint8Array([(10 << 3) | 7, 1]),
          },
          rooms: [{ id: 10 }, { id: 11 }],
          robot: { x: 25582, y: 26094 },
          charger: { x: 25581, y: 26272 },
        },
        names: new Map([[10, "Lavadero"]]),
      }),
      getRoborockDevices: vi.fn().mockResolvedValue([
        {
          duid: "duid-1",
          name: "Saros 20 Neo",
          model: "roborock.vacuum.a296",
          productName: "Qrevo Edge 3 Pro",
          protocolVersion: "1.0",
          firmwareVersion: "02.32.54",
          online: true,
          localKey: "secret",
          shared: false,
        },
        {
          duid: "duid-2",
          name: "Q7",
          model: "roborock.vacuum.sc05",
          protocolVersion: "B01",
          localKey: "secret2",
          shared: true,
        },
      ]),
    };
    const handlers = createHandlers(vi.fn(), deps as unknown as HandlerDeps);
    return { handlers, deps, login };
  }

  test("status", async () => {
    await expect(
      setupRoborock().handlers["/roborock/status"]({})
    ).resolves.toStrictEqual({ loggedIn: false, email: undefined });
    await expect(
      setupRoborock(roborockSession).handlers["/roborock/status"]({
        sessionFile: "/rr.json",
      })
    ).resolves.toStrictEqual({ loggedIn: true, email: "me@example.com" });
  });

  test("requests a code, then logs in with it and saves the session", async () => {
    const { handlers, deps, login } = setupRoborock();
    await expect(
      handlers["/roborock/request-code"]({ email: " Me@Example.com " })
    ).resolves.toStrictEqual({ sent: true, login: pending });
    expect(deps.startRoborockLogin).toHaveBeenCalledWith("Me@Example.com");
    expect(login.requestCode).toHaveBeenCalled();

    await expect(
      handlers["/roborock/login"]({
        email: "me@example.com",
        code: " 123456 ",
        login: pending,
        sessionFile: "/rr.json",
      })
    ).resolves.toStrictEqual({ loggedIn: true, email: "me@example.com" });
    expect(deps.resumeRoborockLogin).toHaveBeenCalledWith(pending);
    expect(login.loginWithCode).toHaveBeenCalledWith("123456");
    expect(deps.saveRoborockSession).toHaveBeenCalledWith(
      roborockSession,
      "/rr.json"
    );
  });

  test("logs in after Homebridge restarted the UI server (e.g. the phone switched to the mail app)", async () => {
    // A new server: nothing in memory, the page sends the pending login back
    const { handlers, deps, login } = setupRoborock();
    await handlers["/roborock/login"]({
      email: "Me@Example.com",
      code: "123456",
      login: JSON.parse(JSON.stringify(pending)),
    });
    expect(deps.startRoborockLogin).not.toHaveBeenCalled();
    expect(deps.resumeRoborockLogin).toHaveBeenCalledWith(pending);
    expect(login.loginWithCode).toHaveBeenCalledWith("123456");
  });

  test.each([
    ["no pending login", undefined, "me@example.com"],
    ["another email's", pending, "other@example.com"],
    [
      "not a Roborock server",
      { ...pending, baseUrl: "https://evil.test" },
      "me@example.com",
    ],
    ["no client ID", { ...pending, clientId: undefined }, "me@example.com"],
  ])("asks for a code first: %s", async (_, state, email) => {
    const { handlers, deps } = setupRoborock();
    await expect(
      handlers["/roborock/login"]({ email, code: "1", login: state })
    ).rejects.toThrow("Ask for a code first.");
    expect(deps.resumeRoborockLogin).not.toHaveBeenCalled();
  });

  test("missing email or code", async () => {
    const { handlers } = setupRoborock();
    await expect(handlers["/roborock/request-code"]({})).rejects.toThrow(
      "Enter the email of your Roborock account."
    );
    await expect(
      handlers["/roborock/login"]({
        email: "me@example.com",
        code: " ",
        login: pending,
      })
    ).rejects.toThrow("Enter the code from the email.");
  });

  test("lists the robots, without their local keys", async () => {
    const { handlers } = setupRoborock(roborockSession);
    const devices = await handlers["/roborock/devices"]({});
    expect(devices).toStrictEqual([
      {
        duid: "duid-1",
        name: "Saros 20 Neo",
        model: "roborock.vacuum.a296",
        productName: "Qrevo Edge 3 Pro",
        protocolVersion: "1.0",
        online: true,
        shared: false,
        supported: true,
        support: {
          level: "known",
          docs: `${SPEEDS_DOC_URL}#roborockvacuuma296--roborock-saros-20-neo`,
        },
      },
      {
        duid: "duid-2",
        name: "Q7",
        model: "roborock.vacuum.sc05",
        productName: undefined,
        protocolVersion: "B01",
        online: undefined,
        shared: true,
        supported: false,
        support: {
          level: "brand",
          docs: `${SPEEDS_DOC_URL}#other-models-default`,
        },
      },
    ]);
    expect(JSON.stringify(devices)).not.toContain("secret");
  });

  test("the map of a robot of the Roborock account, with its rooms' names", async () => {
    const { handlers, deps } = setupRoborock(roborockSession);
    const map = await handlers["/map"]({
      duid: "duid-1",
      ip: "192.168.86.26",
      roborockSessionFile: "/rr.json",
    });
    expect(deps.loadRoborockSession).toHaveBeenCalledWith("/rr.json");
    expect(deps.getRoborockMap).toHaveBeenCalledWith(
      roborockSession,
      "duid-1",
      "192.168.86.26"
    );
    expect(map).toStrictEqual({
      image: {
        top: 10,
        left: 20,
        width: 2,
        height: 1,
        pixels: Buffer.from([(10 << 3) | 7, 1]).toString("base64"),
      },
      rooms: [
        { id: 10, name: "Lavadero" },
        { id: 11, name: undefined },
      ],
      robot: { x: 25582, y: 26094 },
      charger: { x: 25581, y: 26272 },
    });
  });

  test("the map of a Roborock robot needs the Roborock login", async () => {
    const { handlers } = setupRoborock();
    await expect(handlers["/map"]({ duid: "duid-1" })).rejects.toThrow(
      "Log in to your Roborock account first."
    );
  });

  test("not logged in, and logout", async () => {
    const { handlers, deps } = setupRoborock();
    await expect(handlers["/roborock/devices"]({})).rejects.toThrow(
      "Log in to your Roborock account first."
    );
    await expect(
      handlers["/roborock/logout"]({ sessionFile: "/rr.json" })
    ).resolves.toStrictEqual({ loggedIn: false });
    expect(deps.deleteRoborockSession).toHaveBeenCalledWith("/rr.json");
  });

  test("the maps of a robot of the Roborock account", async () => {
    const { handlers, deps } = setupRoborock(roborockSession);
    const device = {
      getMaps: vi.fn().mockResolvedValue([{ id: 1, name: "Upstairs" }]),
      getBackupMaps: vi.fn().mockResolvedValue([]),
      destroy: vi.fn(),
    };
    Object.assign(deps, { connectRoborock: vi.fn().mockResolvedValue(device) });
    await expect(
      handlers["/maps"]({ duid: "duid-1", roborockSessionFile: "/rr.json" })
    ).resolves.toStrictEqual({
      floors: [{ id: 1, name: "Upstairs" }],
      backups: [],
    });
    expect(
      (deps as unknown as { connectRoborock: unknown }).connectRoborock
    ).toHaveBeenCalledWith(roborockSession, "duid-1", undefined);
    expect(device.destroy).toHaveBeenCalled();
    await expect(
      setupRoborock().handlers["/maps"]({ duid: "duid-1" })
    ).rejects.toThrow("Log in to your Roborock account first.");
  });

  test("the routines of a robot of the Roborock account", async () => {
    const { handlers, deps } = setupRoborock(roborockSession);
    const getRoborockRoutines = vi.fn().mockResolvedValue([
      { id: 19799177, name: "Limpieza completa", enabled: true },
      { id: 19799118, name: "Limpieza inteligente", enabled: false },
    ]);
    Object.assign(deps, { getRoborockRoutines });
    await expect(
      handlers["/scenes"]({ duid: "duid-1", roborockSessionFile: "/rr.json" })
    ).resolves.toStrictEqual({
      source: "roborock",
      scenes: [
        { id: "19799177", name: "Limpieza completa", enabled: true },
        { id: "19799118", name: "Limpieza inteligente", enabled: false },
      ],
    });
    expect(getRoborockRoutines).toHaveBeenCalledWith(roborockSession, "duid-1");
    await expect(
      setupRoborock().handlers["/scenes"]({ duid: "duid-1" })
    ).rejects.toThrow("Log in to your Roborock account first.");
  });
});
