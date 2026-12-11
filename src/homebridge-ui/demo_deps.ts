/**
 * The settings page's demo mode (`XRV_UI_DEMO=1` in Homebridge's environment): made-up Xiaomi and Roborock accounts,
 * vacuums, map and robot, so the page can be tried (and its screenshots taken, `npm run docs:screenshots`) without an
 * account or a robot. Nothing here talks to the network, and the logins are in memory only.
 */
import * as miio from "node-miio";
import type {
  CloudDevice,
  CloudSession,
  RoborockDevice,
  RoborockMap,
  RoborockSession,
  XiaomiScene,
} from "node-miio";

import type { HandlerDeps, RoborockLoginFlow } from "./handlers.js";

const XIAOMI_SESSION: CloudSession = {
  userId: "demo",
  ssecurity: "demo",
  serviceToken: "demo",
};

const ROBOROCK_SESSION = {
  email: "demo@example.com",
  baseUrl: "https://euiot.roborock.com",
  clientId: "demo",
  userData: {},
} as unknown as RoborockSession;

/** The vacuums of the Xiaomi account: a model with its own profile, one driven by its MIoT spec, and one offline */
export const DEMO_XIAOMI_DEVICES: CloudDevice[] = [
  {
    did: "100000001",
    name: "Living room vacuum",
    model: "roborock.vacuum.a15",
    token: "0123456789abcdef0123456789abcdef",
    localip: "192.0.2.20",
    isOnline: true,
    server: "de",
    homeId: "1",
    homeOwner: "demo",
  },
  {
    did: "100000002",
    name: "Bedroom vacuum",
    model: "dreame.vacuum.p2009",
    token: "fedcba9876543210fedcba9876543210",
    localip: "192.0.2.21",
    isOnline: true,
    server: "de",
    homeId: "1",
    homeOwner: "demo",
  },
  {
    did: "100000003",
    name: "Old vacuum",
    model: "rockrobo.vacuum.v1",
    token: "00112233445566778899aabbccddeeff",
    localip: "192.0.2.22",
    isOnline: false,
    server: "de",
    homeId: "1",
    homeOwner: "demo",
  },
];

/** The robots of the Roborock account: a model with its own profile, and one with the brand's default modes */
export const DEMO_ROBOROCK_DEVICES: RoborockDevice[] = [
  {
    duid: "demoDuid0001",
    name: "Kitchen robot",
    model: "roborock.vacuum.a65",
    productName: "S7 Max Ultra",
    protocolVersion: "1.0",
    online: true,
    localKey: "demo",
    shared: false,
  },
  {
    duid: "demoDuid0002",
    name: "Office robot",
    model: "roborock.vacuum.a144",
    protocolVersion: "1.0",
    online: true,
    localKey: "demo",
    shared: false,
  },
];

/** The rooms of the demo map: their segment IDs, names and where they are in the image (pixels) */
const ROOMS = [
  { id: 16, name: "Living room", x0: 0, y0: 0, x1: 94, y1: 59 },
  { id: 17, name: "Kitchen", x0: 95, y0: 0, x1: 159, y1: 59 },
  { id: 18, name: "Bedroom", x0: 0, y0: 60, x1: 64, y1: 109 },
  { id: 19, name: "Hallway", x0: 65, y0: 60, x1: 104, y1: 109 },
  { id: 20, name: "Bathroom", x0: 105, y0: 60, x1: 159, y1: 109 },
];

/** Where the image is in the map, in pixels (the robot's coordinates are around 25,000 mm) */
const LEFT = 420;
const TOP = 440;
const WIDTH = 160;
const HEIGHT = 110;

/** The doors: gaps in the walls, as [x0, y0, x1, y1] in pixels */
const DOORS = [
  [94, 20, 95, 35], // living room ↔ kitchen
  [75, 59, 90, 60], // living room ↔ hallway
  [64, 80, 65, 95], // hallway ↔ bedroom
  [104, 80, 105, 95], // hallway ↔ bathroom
];

const mm = (pixels: number, offset: number) =>
  (pixels + offset) * miio.MM_PER_PIXEL;

/**
 * @returns A floor plan of five rooms, as the robot would map it
 */
export function demoMap(): RoborockMap {
  const pixels = new Uint8Array(WIDTH * HEIGHT);
  const isDoor = (x: number, y: number) =>
    DOORS.some(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1);
  for (const room of ROOMS) {
    for (let y = room.y0; y <= room.y1; y++) {
      for (let x = room.x0; x <= room.x1; x++) {
        const wall =
          x === room.x0 || x === room.x1 || y === room.y0 || y === room.y1;
        // A room's pixel: its segment ID, and the lowest 3 bits set
        pixels[x + WIDTH * y] =
          wall && !isDoor(x, y) ? miio.PIXEL.WALL : (room.id << 3) | 7;
      }
    }
  }
  return {
    majorVersion: 1,
    minorVersion: 0,
    mapIndex: 0,
    mapSequence: 1,
    isValid: true,
    image: { top: TOP, left: LEFT, width: WIDTH, height: HEIGHT, pixels },
    rooms: ROOMS.map(({ id, x0, y0, x1, y1 }) => ({
      id,
      x0: mm(x0, LEFT),
      y0: mm(y0, TOP),
      x1: mm(x1, LEFT),
      y1: mm(y1, TOP),
    })),
    charger: { x: mm(40, LEFT), y: mm(3, TOP) },
    robot: { x: mm(140, LEFT), y: mm(12, TOP), angle: 90 },
    path: [],
    gotoPath: [],
    gotoPredictedPath: [],
    zones: [],
    noGoAreas: [],
    noMoppingAreas: [],
    virtualWalls: [],
  };
}

const ROOM_NAMES = new Map(ROOMS.map(({ id, name }) => [id, name]));

/**
 * A connected robot: docked and charged, on its own fan speed and water level tables
 *
 * @param model Its model
 * @returns The robot
 */
function demoRobot(model: string): Awaited<ReturnType<HandlerDeps["connect"]>> {
  const properties: Record<string, unknown> = {
    state: "charging",
    batteryLevel: 100,
    fanSpeed: 102,
    waterBoxMode: 202,
  };
  return {
    miioModel: model,
    getDeviceInfo: async () => ({ fw_ver: "4.1.2_1234" }),
    call: async (method) =>
      method === "get_status"
        ? [
            {
              state: 8,
              battery: 100,
              fan_power: 102,
              water_box_mode: 202,
              in_cleaning: 0,
              error_code: 0,
            },
          ]
        : [],
    property: (name) => properties[name],
    getCloudMap: async () => demoMap(),
    getRoomMap: async () => [...ROOM_NAMES],
    getMaps: async () => [
      { id: 0, name: "Ground floor" },
      { id: 1, name: "First floor" },
    ],
    getBackupMaps: async () => [],
    destroy: () => {},
  };
}

const XIAOMI_SCENES: XiaomiScene[] = [
  {
    id: "1001",
    name: "Leaving home",
    enabled: true,
    homeId: "1",
    dids: ["100000001"],
  },
  {
    id: "1002",
    name: "Quick clean",
    enabled: true,
    homeId: "1",
    dids: ["100000001"],
  },
];

const ROUTINES = [
  { id: 2001, name: "After dinner", enabled: true },
  { id: 2002, name: "Mop the kitchen", enabled: true },
];

/** A QR code that only says "demo" */
const DEMO_QR = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="#fff"/><text x="100" y="110" font-size="32" text-anchor="middle" font-family="sans-serif">demo</text></svg>'
)}`;

/**
 * @returns The handlers' dependencies in demo mode. Logging out and in again works, in memory: a QR login completes on
 * its own after a few seconds, and any code logs in to the Roborock account.
 */
export function createDemoDeps(): HandlerDeps {
  let xiaomi = true;
  let roborock = true;
  const robot = (model: string) => async () => demoRobot(model);

  return {
    // The real levels of the demo's models
    modelSupport: (model) => miio.modelSupport(model),
    loadSession: async () => (xiaomi ? XIAOMI_SESSION : undefined),
    saveSession: async () => {
      xiaomi = true;
    },
    deleteSession: async () => {
      xiaomi = false;
    },
    createCloud: (session) => ({
      session,
      getDevices: async () => DEMO_XIAOMI_DEVICES,
      getScenes: async (_server, options) =>
        XIAOMI_SCENES.filter(
          ({ dids }) => !options?.did || dids.includes(options.did)
        ),
      getRooms: async () => [],
      getMapFileUrl: async () => {
        throw new Error("Demo mode: no map file.");
      },
      download: async () => {
        throw new Error("Demo mode: no map file.");
      },
    }),
    loginWithQrCode: async (onQrCode) => {
      onQrCode({ imageUrl: DEMO_QR, loginUrl: DEMO_QR, timeoutMs: 60_000 });
      await new Promise((resolve) => setTimeout(resolve, 3000));
      return { session: XIAOMI_SESSION } as ReturnType<
        HandlerDeps["createCloud"]
      >;
    },
    connect: async (ip) => {
      const device = DEMO_XIAOMI_DEVICES.find(({ localip }) => localip === ip);
      if (!device?.isOnline) throw new Error("Demo mode: this vacuum is off.");
      return robot(device.model)();
    },
    loadRoborockSession: async () => (roborock ? ROBOROCK_SESSION : undefined),
    saveRoborockSession: async () => {
      roborock = true;
    },
    deleteRoborockSession: async () => {
      roborock = false;
    },
    startRoborockLogin: async (email) => demoLogin(email),
    resumeRoborockLogin: (state) => demoLogin(state.email),
    getRoborockDevices: async () => DEMO_ROBOROCK_DEVICES,
    getRoborockMap: async () => ({ map: demoMap(), names: ROOM_NAMES }),
    getRoborockRoutines: async () => ROUTINES,
    connectRoborock: async (_session, duid) => {
      const device = DEMO_ROBOROCK_DEVICES.find((d) => d.duid === duid);
      if (!device)
        throw new Error("This vacuum is not in your Roborock account.");
      return robot(device.model ?? "")();
    },
  };
}

function demoLogin(email: string): RoborockLoginFlow {
  return {
    state: { email, baseUrl: ROBOROCK_SESSION.baseUrl, clientId: "demo" },
    requestCode: async () => {},
    loginWithCode: async () => ({ ...ROBOROCK_SESSION, email }),
  };
}
