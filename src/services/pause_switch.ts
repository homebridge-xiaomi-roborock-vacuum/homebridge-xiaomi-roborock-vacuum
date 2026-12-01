import { Service } from "homebridge";
import { distinctUntilKeyChanged, filter } from "rxjs";

import { ensureName } from "../utils/ensure_name.js";

import { PluginServiceClass } from "./plugin_service_class.js";
import { RoomsService } from "./rooms_service.js";
import { CoreContext } from "./types.js";

export interface PauseConfig {
  pause: boolean;
  pauseWord: string;
}

export class PauseSwitch extends PluginServiceClass {
  private readonly service: Service;
  constructor(
    coreContext: CoreContext,
    private readonly roomsService: RoomsService
  ) {
    super(coreContext);
    const name = `${this.config.name} ${this.config.pauseWord}`;
    this.service = new this.hap.Service.Switch(name, "Pause Switch");
    ensureName(this.hap, this.service, name);
    this.service
      .getCharacteristic(this.hap.Characteristic.On)
      .onGet(() => this.getPauseState())
      .onSet((newState) => this.setPauseState(newState));
  }

  public async init(): Promise<void> {
    this.deviceManager.stateChanged$
      .pipe(
        filter(({ key }) => key === "cleaning"),
        distinctUntilKeyChanged("value")
      )
      .subscribe(({ value }) => this.changedPause(value));
  }

  public get services(): Service[] {
    return [this.service];
  }

  public changedPause(isCleaning) {
    this.log.debug(`MON changedPause | CleaningState is now ${isCleaning}`);
    this.log.info(
      `changedPause | ${
        isCleaning ? "Paused possible" : "Paused not possible, no cleaning"
      }`
    );
    this.service
      .getCharacteristic(this.hap.Characteristic.On)
      .updateValue(isCleaning === true);
  }

  private async getPauseState() {
    await this.deviceManager.ensureDevice("getPauseState");

    // ensureDevice() resolves only once connected: the state can be read without throwing
    const canBePaused =
      this.deviceManager.isCleaning && !this.deviceManager.isPaused;
    this.log.info(`getPauseState | Pause possible is ${canBePaused}`);
    return canBePaused;
  }

  private async setPauseState(state) {
    await this.deviceManager.ensureDevice("setPauseState");

    try {
      if (state && this.deviceManager.isPaused) {
        if (this.roomsService.roomIdsToClean.size > 0) {
          await this.deviceManager.device.resumeCleanRooms(
            this.roomsService.roomIdsForDevice
          );
          this.log.info(
            `setPauseState | Resume room cleaning, and the device is in state  ${this.deviceManager.state}`
          );
        } else {
          await this.deviceManager.device.activateCleaning();
          this.log.info(
            `setPauseState | Resume normal cleaning, and the device is in state ${this.deviceManager.state}`
          );
        }
      } else if (!state && this.deviceManager.isCleaning) {
        await this.deviceManager.device.pause();
        this.log.info(
          `setPauseState | Pause cleaning, and the device is in state ${this.deviceManager.state}`
        );
      }
    } catch (err) {
      this.log.error(
        `setPauseState | Failed updating pause state ${state}.`,
        err
      );
    }
  }
}
