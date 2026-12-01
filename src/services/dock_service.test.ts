import { getLoggerMock } from "../utils/logger.mock.js";
import {
  createDeviceManagerMock,
  DeviceManagerMock,
} from "./device_manager.mock.js";

import * as HapJs from "@homebridge/hap-nodejs";
import { HAP } from "homebridge";
import { Subject } from "rxjs";
import {
  describe,
  test,
  expect,
  beforeEach,
  afterEach,
  vi,
  type MockInstance,
} from "vitest";

import { applyConfigDefaults } from "./config_service.js";
import { DockService } from "./dock_service.js";

describe("DockService", () => {
  let dockService: DockService;
  let deviceManagerMock: DeviceManagerMock;
  let hap: HAP;

  beforeEach(async () => {
    hap = HapJs;
    const log = getLoggerMock();
    deviceManagerMock = createDeviceManagerMock();
    const config = applyConfigDefaults({});

    dockService = new DockService({
      hap,
      log,
      config,
      deviceManager: deviceManagerMock,
    });

    await dockService.init();
  });

  afterEach(() => {
    (deviceManagerMock.stateChanged$ as Subject<unknown>).complete();
    vi.resetAllMocks();
  });

  describe("stateChanged$", () => {
    let occupancyDetectedSpy: MockInstance;

    beforeEach(() => {
      const [service] = dockService.services;
      occupancyDetectedSpy = vi.spyOn(
        service.getCharacteristic(hap.Characteristic.OccupancyDetected),
        "updateValue"
      );
    });

    test("updates the service on `charging` update (true)", () => {
      (deviceManagerMock.stateChanged$ as Subject<unknown>).next({
        key: "charging",
        value: true,
      });

      expect(occupancyDetectedSpy).toHaveBeenCalledWith(true);
    });

    test("updates the service on `charging` update (true)", () => {
      (deviceManagerMock.stateChanged$ as Subject<unknown>).next({
        key: "charging",
        value: false,
      });

      expect(occupancyDetectedSpy).toHaveBeenCalledWith(false);
    });
  });

  test("getDocked - true", async () => {
    (deviceManagerMock.state as string) = "charging";
    const [service] = dockService.services;
    await expect(
      service
        .getCharacteristic(hap.Characteristic.OccupancyDetected)
        .handleGetRequest()
    ).resolves.toStrictEqual(
      hap.Characteristic.OccupancyDetected.OCCUPANCY_DETECTED
    );
  });

  test("getDocked - true when fully charged", async () => {
    (deviceManagerMock.state as string) = "fully-charged";
    const [service] = dockService.services;
    await expect(
      service
        .getCharacteristic(hap.Characteristic.OccupancyDetected)
        .handleGetRequest()
    ).resolves.toStrictEqual(
      hap.Characteristic.OccupancyDetected.OCCUPANCY_DETECTED
    );
  });

  test("getDocked - false", async () => {
    const [service] = dockService.services;
    await expect(
      service
        .getCharacteristic(hap.Characteristic.OccupancyDetected)
        .handleGetRequest()
    ).resolves.toStrictEqual(
      hap.Characteristic.OccupancyDetected.OCCUPANCY_NOT_DETECTED
    );
  });
});
