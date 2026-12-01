import { getLoggerMock, LoggerMock } from "../utils/logger.mock.js";
import {
  createDeviceManagerMock,
  DeviceManagerMock,
} from "./device_manager.mock.js";
import { createMainServiceMock, MainServiceMock } from "./main_service.mock.js";
import { createProductInfoMock, ProductInfoMock } from "./product_info.mock.js";
import { findSpeedModesMock } from "./water_box_service.test.mock.js";

import * as HapJs from "@homebridge/hap-nodejs";
import { HAP } from "homebridge";
import { ReplaySubject, Subject } from "rxjs";
import { describe, test, expect, beforeEach, afterEach, vi } from "vitest";

import type { ModesHomekitVsMiLevel } from "../models/types.js";

import { applyConfigDefaults } from "./config_service.js";
import { WaterBoxService } from "./water_box_service.js";

/** node-miio's "gen1" water levels, with the HomeKit slider levels of `findSpeedModes` */
const GEN1_WATER: ModesHomekitVsMiLevel[] = [
  { homekitTopLevel: 0, miLevel: 200, name: "Off" },
  { homekitTopLevel: 33, miLevel: 201, name: "Light" },
  { homekitTopLevel: 66, miLevel: 202, name: "Medium" },
  { homekitTopLevel: 100, miLevel: 203, name: "High" },
];

describe("WaterBoxService", () => {
  let waterboxService: WaterBoxService;
  let deviceManagerMock: DeviceManagerMock;
  let mainService: MainServiceMock;
  let hap: HAP;
  let productInfoService: ProductInfoMock;
  let log: LoggerMock;

  beforeEach(async () => {
    hap = HapJs;
    log = getLoggerMock();

    deviceManagerMock = createDeviceManagerMock();
    productInfoService = createProductInfoMock();
    mainService = createMainServiceMock();

    const config = applyConfigDefaults({ legacyCareSensors: true });

    waterboxService = new WaterBoxService(
      {
        hap,
        log,
        config,
        deviceManager: deviceManagerMock,
      },
      productInfoService,
      mainService
    );

    await waterboxService.init();
  });

  afterEach(() => {
    findSpeedModesMock.mockClear();
  });

  test("only 1 service is exposed", () => {
    expect(waterboxService.services).toHaveLength(1);
  });

  test("registers 4 characteristics", () => {
    const service = waterboxService.services[0];
    expect(service.characteristics).toHaveLength(4);
  });

  describe("Characteristic getters", () => {
    test("should return rotation speed 0 and ON as false (no water mode supported)", async () => {
      const service = waterboxService.services[0];
      await expect(
        service.getCharacteristic(hap.Characteristic.On)["getHandler"]()
      ).resolves.toEqual(false);
      await expect(
        service
          .getCharacteristic(hap.Characteristic.RotationSpeed)
          ["getHandler"]()
      ).resolves.toEqual(0);
    });

    test("should return rotation speed 0 and ON as false (actually off)", async () => {
      findSpeedModesMock.mockReturnValueOnce({ waterspeed: GEN1_WATER });
      deviceManagerMock.device.getWaterBoxMode = vi.fn().mockResolvedValue(200);
      const service = waterboxService.services[0];
      await expect(
        service.getCharacteristic(hap.Characteristic.On)["getHandler"]()
      ).resolves.toEqual(false);
      await expect(
        service
          .getCharacteristic(hap.Characteristic.RotationSpeed)
          ["getHandler"]()
      ).resolves.toEqual(0);
    });

    test("should return rotation speed 33 and ON as true", async () => {
      findSpeedModesMock.mockReturnValueOnce({ waterspeed: GEN1_WATER });
      findSpeedModesMock.mockReturnValueOnce({ waterspeed: GEN1_WATER });
      deviceManagerMock.device!.getWaterBoxMode = vi
        .fn()
        .mockResolvedValue(201);
      const service = waterboxService.services[0];
      await expect(
        service.getCharacteristic(hap.Characteristic.On)["getHandler"]()
      ).resolves.toEqual(true);
      await expect(
        service
          .getCharacteristic(hap.Characteristic.RotationSpeed)
          ["getHandler"]()
      ).resolves.toEqual(33);
    });
  });

  describe("Characteristics setters", () => {
    test("should log and stop when water mode is not supported (rotation speed)", async () => {
      const service = waterboxService.services[0];
      service.getCharacteristic(hap.Characteristic.RotationSpeed).setValue(35);
      await new Promise((resolve) => process.nextTick(resolve));
      expect(log.info).toHaveBeenCalledWith(
        "setWaterSpeed | Model does not support the water mode"
      );
    });

    test("should log and stop when water mode is not supported (on/off)", async () => {
      const service = waterboxService.services[0];
      service.getCharacteristic(hap.Characteristic.On).setValue(false);
      await new Promise((resolve) => process.nextTick(resolve));
      expect(log.info).toHaveBeenCalledWith(
        "setWaterSpeed | Model does not support the water mode"
      );
    });

    test("setting to ON does nothing", async () => {
      const service = waterboxService.services[0];
      service.getCharacteristic(hap.Characteristic.On).setValue(true);
      await new Promise((resolve) => process.nextTick(resolve));
      expect(log.info).not.toHaveBeenCalledWith(
        "setWaterSpeed | Model does not support the water mode"
      );
    });

    test("should disable water mode on OFF", async () => {
      expect(mainService.cachedState.get("WaterSpeed")).toBeUndefined();
      expect(mainService.cachedState.get("WaterSpeedName")).toBeUndefined();
      findSpeedModesMock.mockReturnValueOnce({ waterspeed: GEN1_WATER });
      const service = waterboxService.services[0];
      service.getCharacteristic(hap.Characteristic.On).setValue(false);
      await new Promise((resolve) => process.nextTick(resolve));
      expect(mainService.cachedState.get("WaterSpeed")).toBe(200);
      expect(mainService.cachedState.get("WaterSpeedName")).toBe("Off");
    });
  });

  describe("setWaterSpeed", () => {
    const WITH_CUSTOM: ModesHomekitVsMiLevel[] = [
      ...GEN1_WATER.slice(0, 3),
      { homekitTopLevel: 100, miLevel: 204, name: "Custom" },
    ];
    beforeEach(() => {
      findSpeedModesMock.mockReturnValue({ waterspeed: WITH_CUSTOM });
    });
    afterEach(() => {
      findSpeedModesMock.mockReturnValue({});
    });

    test.each([
      [1, 201, "Light"],
      [34, 202, "Medium"],
      [100, 204, "Custom"],
    ])("%p%% sets the water level %p (%s)", async (level, miLevel, name) => {
      await waterboxService.setWaterSpeed(level);
      expect(deviceManagerMock.device.setWaterBoxMode).toHaveBeenCalledWith(
        miLevel
      );
      expect(mainService.cachedState.get("WaterSpeedName")).toBe(name);
    });

    test("sets a level by its mode name", async () => {
      await waterboxService.setWaterSpeed("Medium");
      expect(deviceManagerMock.device.setWaterBoxMode).toHaveBeenCalledWith(
        202
      );
    });

    test("ignores an unknown mode name", async () => {
      await waterboxService.setWaterSpeed("Flood");
      expect(deviceManagerMock.device.setWaterBoxMode).not.toHaveBeenCalled();
      expect(log.info).toHaveBeenCalledWith(
        'setWaterSpeed | Mode "Flood" does not exist.'
      );
    });

    test("the Custom level sets the fan speed to Custom too", async () => {
      await waterboxService.setWaterSpeed("Custom");
      expect(mainService.setSpeed).toHaveBeenCalledWith("Custom");
    });

    test("the Custom level leaves the fan alone when it's already Custom", async () => {
      mainService.cachedState.set("FanSpeedName", "Custom");
      await waterboxService.setWaterSpeed("Custom");
      expect(mainService.setSpeed).not.toHaveBeenCalled();
    });

    test("leaving the Custom level sets the fan speed to Balanced", async () => {
      mainService.cachedState.set("FanSpeedName", "Custom");
      await waterboxService.setWaterSpeed("Light");
      expect(mainService.setSpeed).toHaveBeenCalledWith("Balanced");
    });

    test("other levels leave the fan alone", async () => {
      await waterboxService.setWaterSpeed("Light");
      expect(mainService.setSpeed).not.toHaveBeenCalled();
    });

    test("stops on models without setWaterBoxMode", async () => {
      (deviceManagerMock as { device: unknown }).device = {};
      await waterboxService.setWaterSpeed("Light");
      expect(log.info).toHaveBeenCalledWith(
        "setWaterSpeed | Model does not support the water mode"
      );
      expect(mainService.setSpeed).not.toHaveBeenCalled();
    });
  });

  test("onGet is 0 on models without getWaterBoxMode", async () => {
    (deviceManagerMock as { device: unknown }).device = {};
    await expect(
      waterboxService.services[0]
        .getCharacteristic(hap.Characteristic.RotationSpeed)
        .handleGetRequest()
    ).resolves.toBe(0);
  });

  test("the On switch follows the cleaning state", () => {
    const on = waterboxService.services[0].getCharacteristic(
      hap.Characteristic.On
    );
    (deviceManagerMock.stateChanged$ as Subject<unknown>).next({
      key: "cleaning",
      value: true,
    });
    expect(on.value).toBe(true);
    (deviceManagerMock.stateChanged$ as Subject<unknown>).next({
      key: "cleaning",
      value: false,
    });
    expect(on.value).toBe(false);
  });
});

describe("WaterBoxService: water level changed from the app", () => {
  test("the robot's preset (e.g. SmartPlan) is logged as such, not as an unsupported level", async () => {
    const log = getLoggerMock();
    const deviceManagerMock = createDeviceManagerMock();
    deviceManagerMock.reportedModes = {
      fanSpeeds: [],
      waterBoxModes: [],
      presets: [
        { name: "SmartPlan", fanSpeed: 110, waterBoxMode: 209, mopRoute: 306 },
      ],
    };
    const service = new WaterBoxService(
      {
        hap: HapJs,
        log,
        config: applyConfigDefaults({}),
        deviceManager: deviceManagerMock,
      },
      createProductInfoMock(),
      createMainServiceMock()
    );
    await service.init();
    (
      deviceManagerMock.stateChanged$ as unknown as {
        next: (e: unknown) => void;
      }
    ).next({
      key: "waterBoxMode",
      value: 209,
    });
    expect(log.info).toHaveBeenCalledWith(
      'changedWaterSpeed | The robot\'s "SmartPlan" preset is on (water level 209)'
    );
    expect(log.warn).not.toHaveBeenCalled();
  });

  test('follows node-miio\'s "waterBoxMode" events', async () => {
    const log = getLoggerMock();
    const deviceManagerMock = createDeviceManagerMock();
    const service = new WaterBoxService(
      {
        hap: HapJs,
        log,
        config: applyConfigDefaults({}),
        deviceManager: deviceManagerMock,
      },
      createProductInfoMock(),
      createMainServiceMock()
    );
    await service.init();
    (
      deviceManagerMock.stateChanged$ as unknown as {
        next: (e: unknown) => void;
      }
    ).next({ key: "waterBoxMode", value: 202 });
    expect(log.info).toHaveBeenCalledWith(
      "MON changedWaterSpeed | WaterBoxMode is now 202%"
    );
  });

  test("a level reported before the firmware is known is looked up once it is", async () => {
    const log = getLoggerMock();
    const deviceManagerMock = createDeviceManagerMock();
    const firmware$ = new ReplaySubject<string | undefined>(1);
    const productInfo = Object.assign(createProductInfoMock(), { firmware$ });
    const service = new WaterBoxService(
      {
        hap: HapJs,
        log,
        config: applyConfigDefaults({}),
        deviceManager: deviceManagerMock,
      },
      productInfo,
      createMainServiceMock()
    );
    await service.init();
    findSpeedModesMock.mockReturnValue({ waterspeed: GEN1_WATER });
    try {
      (
        deviceManagerMock.stateChanged$ as unknown as {
          next: (e: unknown) => void;
        }
      ).next({ key: "waterBoxMode", value: 202 });
      expect(log.info).not.toHaveBeenCalled();

      firmware$.next("3.5.8");
      expect(log.info).toHaveBeenCalledWith(
        "changedWaterSpeed | Speed was changed to 202% (Medium), for HomeKit 66%"
      );
      const [rotationSpeed, on] = [
        HapJs.Characteristic.RotationSpeed,
        HapJs.Characteristic.On,
      ].map((c) => service.services[0].getCharacteristic(c).value);
      expect(rotationSpeed).toBe(66);
      expect(on).toBe(true);
    } finally {
      findSpeedModesMock.mockReturnValue({});
    }
  });

  test("an unknown level is logged as not supported", async () => {
    const log = getLoggerMock();
    const deviceManagerMock = createDeviceManagerMock();
    const service = new WaterBoxService(
      {
        hap: HapJs,
        log,
        config: applyConfigDefaults({}),
        deviceManager: deviceManagerMock,
      },
      createProductInfoMock(),
      createMainServiceMock()
    );
    await service.init();
    (
      deviceManagerMock.stateChanged$ as unknown as {
        next: (e: unknown) => void;
      }
    ).next({ key: "waterBoxMode", value: 299 });
    expect(log.warn).toHaveBeenCalledWith(
      "WAR changedWaterSpeed | Speed was changed to 299%, this speed is not supported"
    );
  });
});
