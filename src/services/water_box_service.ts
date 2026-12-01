import { Service } from "homebridge";
import { combineLatest, distinctUntilKeyChanged, filter } from "rxjs";

import { ensureName } from "../utils/ensure_name.js";
import { findSpeedModes } from "../utils/find_speed_modes.js";
import { supports } from "../utils/supports.js";

import { MainService } from "./main_service.js";
import { PluginServiceClass } from "./plugin_service_class.js";
import { ProductInfo } from "./product_info.js";
import { CoreContext } from "./types.js";

export interface WaterBoxConfig {
  waterBox: boolean;
}

export class WaterBoxService extends PluginServiceClass {
  private readonly service: Service;
  constructor(
    coreContext: CoreContext,
    private readonly productInfo: ProductInfo,
    private readonly mainService: MainService
  ) {
    super(coreContext);
    const name = `${this.config.name} Water Box`;
    this.service = new this.hap.Service.Fan(name, "Water Box");
    ensureName(this.hap, this.service, name);
    this.service
      .getCharacteristic(this.hap.Characteristic.RotationSpeed)
      .onGet(() => this.getWaterSpeed())
      .onSet((newState) => this.setWaterSpeed(newState));

    // We need to handle the ON/OFF characteristic (https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/284)
    this.service
      .getCharacteristic(this.hap.Characteristic.On)
      .onGet(async () => (await this.getWaterSpeed()) > 0)
      .onSet(async (newState) => {
        // Set to 0% (Off) when receiving an OFF request, do nothing otherwise.
        if (!newState) {
          await this.setWaterSpeed(0);
        }
      });
  }

  public async init(): Promise<void> {
    this.deviceManager.stateChanged$
      .pipe(
        filter(({ key }) => key === "cleaning"),
        distinctUntilKeyChanged("value")
      )
      .subscribe(({ value: isCleaning }) => {
        this.service
          .getCharacteristic(this.hap.Characteristic.On)
          .updateValue(isCleaning as boolean);
      });

    // The water levels depend on the firmware: wait for it (the first state can arrive before it)
    combineLatest([
      this.deviceManager.stateChanged$.pipe(
        filter(({ key }) => key === "waterBoxMode"),
        distinctUntilKeyChanged("value")
      ),
      this.productInfo.firmware$,
    ]).subscribe(([{ value: speed }]) => {
      this.log.info(`MON changedWaterSpeed | WaterBoxMode is now ${speed}%`);

      const speedMode = this.findWaterSpeedModeFromMiio(speed);
      const preset = this.deviceManager.reportedModes?.presets?.find(
        ({ waterBoxMode }) => waterBoxMode === speed
      );

      if (typeof speedMode === "undefined" && preset) {
        // e.g. SmartPlan: the robot picks the settings (a Matter clean mode, with `serviceType: "vacuum"`)
        this.log.info(
          `changedWaterSpeed | The robot's "${preset.name}" preset is on (water level ${speed})`
        );
      } else if (typeof speedMode === "undefined") {
        this.log.warn(
          `WAR changedWaterSpeed | Speed was changed to ${speed}%, this speed is not supported`
        );
      } else {
        const { homekitTopLevel, name } = speedMode;
        this.log.info(
          `changedWaterSpeed | Speed was changed to ${speed}% (${name}), for HomeKit ${homekitTopLevel}%`
        );
        this.service
          .getCharacteristic(this.hap.Characteristic.RotationSpeed)
          .updateValue(homekitTopLevel);
        this.service
          .getCharacteristic(this.hap.Characteristic.On)
          .updateValue(homekitTopLevel > 0);
      }
    });
  }

  public get services() {
    return [this.service];
  }

  public async setWaterSpeed(speed) {
    await this.deviceManager.ensureDevice("setWaterSpeed");

    if (typeof speed === "number") {
      this.log.debug(
        `ACT setWaterSpeed | Speed got ${speed}% over HomeKit > CLEANUP.`
      );
    }

    // Get the speed modes for this model
    const speedModes =
      findSpeedModes(
        this.deviceManager.model,
        this.productInfo.firmware,
        this.deviceManager.reportedModes
      ).waterspeed || [];

    // If the robot does not support water-mode cleaning
    if (speedModes.length === 0) {
      this.log.info(`setWaterSpeed | Model does not support the water mode`);
      return;
    }

    let miLevel: number | null = null;
    let name: string | null = null;

    if (typeof speed === "number") {
      // Speed set by number
      // gen1 has maximum of 91%, so anything over that won't work. Getting safety maximum.
      const safeSpeed = Math.min(
        speed,
        speedModes[speedModes.length - 1].homekitTopLevel
      );

      // Find the minimum homekitTopLevel that matches the desired speed
      const speedMode = speedModes.find(
        (mode) => safeSpeed <= mode.homekitTopLevel
      )!;
      miLevel = speedMode.miLevel;
      name = speedMode.name;
    } else {
      // Set by mode name
      const speedMode = speedModes.find((mode) => mode.name === speed);

      if (speedMode == null) {
        this.log.info(`setWaterSpeed | Mode "${speed}" does not exist.`);
        return;
      }
      miLevel = speedMode.miLevel;
      name = speedMode.name;
    }

    this.log.info(
      `ACT setWaterSpeed | WaterBoxMode set to ${miLevel} over miIO for "${name}".`
    );

    // Save the latest set speed for handling the "custom" speed later
    this.mainService.cachedState.set("WaterSpeed", miLevel);
    this.mainService.cachedState.set("WaterSpeedName", name);

    const { device } = this.deviceManager;
    if (!supports(device, "setWaterBoxMode")) {
      this.log.info(`setWaterSpeed | Model does not support the water mode`);
      return;
    }
    await device.setWaterBoxMode(miLevel);

    // If speed is "custom", also set the water speed to "custom" (for Xiaomi App)
    if (
      name === "Custom" &&
      this.mainService.cachedState.get("FanSpeedName") !== "Custom"
    ) {
      await this.mainService.setSpeed("Custom");
    }
    // If speed is not "custom" remove set the water speed also to a fixed value (for Xiaomi App)
    else if (
      name !== "Custom" &&
      this.mainService.cachedState.get("FanSpeedName") === "Custom"
    ) {
      await this.mainService.setSpeed("Balanced");
    }
  }

  private async getWaterSpeed() {
    await this.deviceManager.ensureDevice("getWaterSpeed");

    const { device } = this.deviceManager;
    if (!supports(device, "getWaterBoxMode")) {
      return 0;
    }
    const speed = await device.getWaterBoxMode();
    this.log.info(
      `getWaterSpeed | WaterBoxMode is ${speed} over miIO. Converting to HomeKit`
    );

    const waterSpeed = this.findWaterSpeedModeFromMiio(speed);

    let homekitValue = 0;
    if (waterSpeed) {
      const { homekitTopLevel, name } = waterSpeed;
      this.log.info(
        `getWaterSpeed | WaterBoxMode is ${speed} over miIO "${name}" > HomeKit speed ${homekitTopLevel}%`
      );
      homekitValue = homekitTopLevel || 0;
    }
    this.service
      .getCharacteristic(this.hap.Characteristic.On)
      .updateValue(homekitValue > 0);
    return homekitValue;
  }

  private findWaterSpeedModeFromMiio(speed) {
    // Get the speed modes for this model
    const speedModes =
      findSpeedModes(
        this.deviceManager.model,
        this.productInfo.firmware,
        this.deviceManager.reportedModes
      ).waterspeed || [];

    // Find speed mode that matches the miLevel
    return speedModes.find((mode) => mode.miLevel === speed);
  }
}
