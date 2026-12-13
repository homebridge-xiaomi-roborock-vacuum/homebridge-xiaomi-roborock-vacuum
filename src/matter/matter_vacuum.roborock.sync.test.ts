import { createHomebridgeMock } from "../test.mocks.js";
import { getLoggerMock } from "../utils/logger.mock.js";

import type { MatterAPI, MatterHandlerContext } from "homebridge";
import * as nodeMiio from "node-miio";
import type { Subscription } from "rxjs";
import {
  describe,
  test,
  expect,
  beforeEach,
  afterEach,
  vi,
  type Mocked,
} from "vitest";

import { applyConfigDefaults } from "../services/config_service.js";
import { DeviceManager } from "../services/device_manager.js";
import { findSpeedModes } from "../utils/find_speed_modes.js";

import { OperationalState, RunMode } from "./constants.js";
import { MatterVacuum } from "./matter_vacuum.js";

// The real node-miio, except for the connection: `device()` returns a Roborock vacuum that answers from `status`
vi.mock("node-miio", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node-miio")>()),
  device: vi.fn(),
}));
const miio = vi.mocked(nodeMiio);

/** The robot's `get_status` (the legacy Roborock protocol) */
const status: Record<string, unknown> = {};

/** The commands sent to the robot */
const commands: Array<[string, unknown]> = [];

function createRobot() {
  const call = vi.fn(async (method: string, params: unknown) => {
    switch (method) {
      case "get_status":
        return [{ ...status }];
      case "get_consumable":
        return [{}];
      default:
        commands.push([method, params]);
        return ["ok"];
    }
  });
  const handle = {
    ref: { release: vi.fn() },
    // `connected`: otherwise the device manager reconnects on every poll
    api: { id: 1234, model: "roborock.vacuum.s5", call, connected: true },
  };
  return new miio.Vacuum(handle as never);
}

const context: MatterHandlerContext = { uuid: "uuid" };

describe("MatterVacuum, following a real node-miio Roborock vacuum (in_cleaning)", () => {
  const log = getLoggerMock();
  let matter: Mocked<MatterAPI>;
  let deviceManager: DeviceManager;
  let vacuum: MatterVacuum;

  /** What the device manager does every 30s (called directly: the test doesn't wait for the timer) */
  const poll = async (values: Record<string, unknown>) => {
    Object.assign(status, values);
    await (
      deviceManager as unknown as { getState(): Promise<void> }
    ).getState();
    // node-miio's state events, then the plugin's updates
    await new Promise((resolve) => setTimeout(resolve, 150));
  };

  const operationalState = () =>
    matter.updateAccessoryState.mock.calls
      .filter(
        ([, cluster, attributes]) =>
          cluster === "rvcOperationalState" && "operationalState" in attributes
      )
      .at(-1)?.[2].operationalState;

  const handlers = () =>
    vacuum.build().handlers as unknown as Required<
      NonNullable<ReturnType<MatterVacuum["build"]>["handlers"]>
    >;

  beforeEach(async () => {
    commands.length = 0;
    Object.assign(status, {
      state: 8,
      battery: 80,
      fan_power: 102,
      in_cleaning: 0,
      in_returning: 0,
    });
    miio.device.mockResolvedValue(createRobot() as never);
    matter = {
      uuid: { generate: vi.fn((id: string) => `uuid:${id}`) },
      deviceTypes: { RoboticVacuumCleaner: { name: "RoboticVacuumCleaner" } },
      status: {},
      registerPlatformAccessories: vi.fn().mockResolvedValue(undefined),
      updateAccessoryState: vi.fn().mockResolvedValue(undefined),
      getAccessoryState: vi.fn().mockResolvedValue(undefined),
    } as unknown as Mocked<MatterAPI>;

    deviceManager = new DeviceManager(createHomebridgeMock().hap, log, {
      ip: "192.168.0.1",
      token: "token",
    });
    // Connected (and polled once)
    await new Promise(setImmediate);
    // Its 30s polling: the test polls by itself
    (
      deviceManager as unknown as { statePollingSubscription?: Subscription }
    ).statePollingSubscription?.unsubscribe();
    await poll({});
    vacuum = new MatterVacuum({
      matter,
      log,
      config: applyConfigDefaults({ name: "Robot", did: "123" }),
      deviceManager,
      serialNumber: "SN1",
      firmware: "3.5.8",
      speedModes: findSpeedModes("roborock.vacuum.s5"),
      rooms: [
        { id: "16", name: "Kitchen" },
        { id: "17", name: "Living room" },
      ],
    });
    await vacuum.register();
    await new Promise(setImmediate);
  });

  afterEach(() => vacuum.stop());

  test("a cleaning started from the app: not the rooms selected for the next one", async () => {
    await handlers().serviceArea.selectAreas!({ newAreas: [17] }, context);
    matter.updateAccessoryState.mockClear();
    await poll({ state: 18, in_cleaning: 3 });
    expect(matter.updateAccessoryState).toHaveBeenCalledWith(
      vacuum.uuid,
      "serviceArea",
      { selectedAreas: [] }
    );
  });

  test("a mop wash mid-session keeps the rooms; the end of the task (only in_cleaning changes) clears them", async () => {
    await handlers().serviceArea.selectAreas!({ newAreas: [17] }, context);
    await handlers().rvcRunMode.changeToMode!(
      { newMode: RunMode.Cleaning },
      context
    );
    await poll({ state: 18, in_cleaning: 3 });
    expect(operationalState()).toBe(OperationalState.Running);

    // Back to the dock to wash the mop, then charging mid-session: the task stays set
    await poll({ state: 23 });
    expect(operationalState()).toBe(OperationalState.CleaningMop);
    await poll({ state: 8 });
    expect(operationalState()).toBe(OperationalState.Charging);
    await poll({ state: 10 });
    commands.length = 0;
    await handlers().rvcOperationalState.resume!(undefined, context);
    expect(commands.map(([method]) => method)).toContain(
      "resume_segment_clean"
    );

    // Cancelled in the app while charging: only in_cleaning changes
    await poll({ state: 8, in_cleaning: 3 });
    matter.updateAccessoryState.mockClear();
    await poll({ in_cleaning: 0 });
    expect(matter.updateAccessoryState).toHaveBeenCalledWith(
      vacuum.uuid,
      "serviceArea",
      { currentArea: null }
    );
    // The selection too: everywhere for the next one
    expect(matter.updateAccessoryState).toHaveBeenCalledWith(
      vacuum.uuid,
      "serviceArea",
      { selectedAreas: [] }
    );
    commands.length = 0;
    await handlers().rvcOperationalState.resume!(undefined, context);
    expect(commands.map(([method]) => method)).not.toContain(
      "resume_segment_clean"
    );
  });
});
