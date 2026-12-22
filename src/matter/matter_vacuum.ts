import type { MatterAccessory, MatterAPI } from "homebridge";
import { concatMap, type Observable, startWith, Subscription } from "rxjs";

import { ACCESSORY_NAME, PLUGIN_NAME } from "../constants.js";
import type { ModelDefinition } from "../models/types.js";
import type { Config } from "../services/config_service.js";
import type {
  DeviceManager,
  ErrorChangedEvent,
  StateChangedEvent,
} from "../services/device_manager.js";
import type { ResolvedRoom } from "../services/rooms_service.js";
import type { Logger } from "../utils/logger.js";
import { supports } from "../utils/supports.js";

import {
  buildCleanModes,
  type CleanMode,
  findCleanMode,
} from "./clean_modes.js";
import {
  ErrorState,
  OperationalState,
  PowerSource,
  RunMode,
  SUPPORTED_OPERATIONAL_STATES,
  SUPPORTED_RUN_MODES,
} from "./constants.js";
import {
  toBatChargeLevel,
  toBatChargeState,
  toErrorStateId,
  toOperationalState,
} from "./rvc_mappings.js";

export interface MatterVacuumOptions {
  matter: MatterAPI;
  log: Logger;
  config: Config;
  deviceManager: DeviceManager;
  /** The robot's serial number and firmware */
  serialNumber: string;
  firmware?: string;
  /** The robot's fan speeds and water levels */
  speedModes: ModelDefinition;
  /** The rooms (from `rooms` or `autoroom`), exposed as Matter service areas */
  rooms: ResolvedRoom[];
  /** The room the robot is in (from the Xiaomi Cloud's map, when enabled) */
  currentRoom$?: Observable<string | undefined>;
  /** What the UUID is generated from (see `matterIdentity`). Without it: the `did`, or the name */
  uuidSeed?: string;
}

interface Area {
  areaId: number;
  /** The name shown in the controller (unique, as Matter requires) */
  name: string;
  room: ResolvedRoom;
}

/**
 * Room IDs are numbers on most models, but Matter area IDs must be: the others are numbered by position.
 * Matter also rejects rooms without a name, or with the same name: they get their ID.
 */
function toAreas(rooms: ResolvedRoom[]): Area[] {
  const allNumeric = rooms.every(({ id }) => /^\d+$/.test(`${id}`));
  const names = new Set<string>();
  return rooms.map((room, index) => {
    let name = `${room.name ?? ""}`.trim().slice(0, 128) || `Room ${room.id}`;
    if (names.has(name)) name = `${name} (${room.id})`.slice(0, 128);
    names.add(name);
    return { areaId: allNumeric ? Number(room.id) : index + 1, name, room };
  });
}

/** The room IDs as the robot takes them: numeric IDs as numbers (#1032) */
function toDeviceRoomIds(areas: Area[]): number[] {
  return areas.map(({ room }) =>
    /^\d+$/.test(`${room.id}`) ? Number(room.id) : room.id
  ) as number[];
}

/**
 * Whether the robot has a cleaning task, from its task flag (`cleaningMode`: Roborock's `in_cleaning`), which stays set
 * while it washes the mop or recharges mid-session.
 *
 * @returns `undefined` when the robot doesn't report it (or reports something else, e.g. the Dreame robots' modes)
 */
function hasCleaningTask(cleaningMode: unknown): boolean | undefined {
  switch (cleaningMode) {
    case "idle":
      return false;
    case "cleaning":
    case "zone-cleaning":
    case "room-cleaning":
      return true;
  }
  return undefined;
}

/**
 * The operational states that are part of a cleaning session, for the robots without a task flag: cleaning, paused,
 * an error, and the dock's chores (washing the mop, emptying the dust bin...) or going back to it mid-session.
 */
const SESSION_STATES = new Set<OperationalState>([
  OperationalState.Running,
  OperationalState.Paused,
  OperationalState.Error,
  OperationalState.SeekingCharger,
  OperationalState.CleaningMop,
  OperationalState.EmptyingDustBin,
  OperationalState.FillingWaterTank,
]);

/**
 * The vacuum as a Matter Robotic Vacuum Cleaner (`serviceType: "vacuum"`), the native robot vacuum of Apple Home and
 * the other Matter controllers: start/stop, pause/resume, go to the dock, the clean modes (fan speed and water
 * level), the rooms, the battery and the errors.
 *
 * Homebridge publishes it on its own Matter server, with its own pairing code (as Apple Home requires for robot
 * vacuums). It's registered on every start: Homebridge can't restore the handlers from its cache.
 */
export class MatterVacuum {
  public readonly uuid: string;
  private readonly matter: MatterAPI;
  private readonly log: Logger;
  private readonly deviceManager: DeviceManager;
  private readonly cleanModes: CleanMode[];
  private readonly areas: Area[];
  private readonly subscriptions = new Subscription();
  /** The areas selected in the controller for the next cleaning (empty: everywhere) */
  private selectedAreas: number[] = [];
  /**
   * The areas of the current room cleaning (to resume it).
   *
   * Skipping an area (`skipArea`) isn't supported: Homebridge (2.5) answers it with matter.js's base implementation,
   * which always fails, even after the plugin's handler.
   */
  private activeAreas: number[] = [];
  private currentRoom?: string;
  /** Whether a cleaning session is in progress, as last seen from the robot (see {@link inSession}) */
  private sessionActive = false;
  /** Whether the controller started the cleaning the robot is about to report (otherwise, it came from the app) */
  private startedHere = false;
  private registered = false;

  constructor(private readonly options: MatterVacuumOptions) {
    this.matter = options.matter;
    this.log = options.log;
    this.deviceManager = options.deviceManager;
    this.uuid = this.matter.uuid.generate(
      `${PLUGIN_NAME}-matter-${options.uuidSeed ?? options.config.did ?? options.config.name}`
    );
    this.cleanModes = buildCleanModes(
      options.speedModes,
      this.deviceManager.reportedModes?.presets
    );
    this.areas = toAreas(options.rooms);
  }

  /** The Matter accessory to register */
  public build(): MatterAccessory {
    const { config, serialNumber, firmware } = this.options;
    const state = `${this.deviceManager.property("state") ?? ""}`;
    const battery = this.batteryLevel;
    const currentCleanMode =
      this.currentCleanMode ?? this.cleanModes[0]?.mode ?? 1;
    const operationalState =
      toOperationalState(state, battery) ?? OperationalState.Docked;

    return {
      UUID: this.uuid,
      displayName: config.name,
      deviceType: this.matter.deviceTypes.RoboticVacuumCleaner,
      serialNumber,
      // Robots of a Roborock app account aren't Xiaomi ones
      manufacturer: config.duid ? "Roborock" : "Xiaomi",
      // Homebridge sends the model as the Matter product name, which Apple Home uses as the accessory's name when it's
      // paired (e.g. "roborock.vacuum.a296"): the configured name instead. The real model is in the logs.
      model: config.name,
      firmwareRevision: firmware,
      context: {},
      // The robots take a new fan speed or water level while cleaning. Without it, Homebridge (2.5.1+) rejects the clean
      // mode changes while the robot isn't idle, as the Matter spec requires.
      features: { rvcCleanMode: { directModeChange: true } },
      clusters: {
        rvcRunMode: {
          supportedModes: SUPPORTED_RUN_MODES,
          currentMode: this.deviceManager.isCleaning
            ? RunMode.Cleaning
            : RunMode.Idle,
        },
        rvcCleanMode: {
          supportedModes: this.cleanModes.map(({ label, mode, modeTags }) => ({
            label,
            mode,
            modeTags,
          })),
          currentMode: currentCleanMode,
        },
        rvcOperationalState: {
          operationalStateList: SUPPORTED_OPERATIONAL_STATES,
          operationalState,
          operationalError: { errorStateId: ErrorState.NoError },
        },
        serviceArea: {
          supportedAreas: this.areas.map(({ areaId, name }) => ({
            areaId,
            mapId: null,
            areaInfo: {
              locationInfo: {
                locationName: name,
                floorNumber: null,
                areaType: null,
              },
              landmarkInfo: null,
            },
          })),
          selectedAreas: [],
          currentArea: null,
        },
        powerSource: {
          status: PowerSource.Status.Active,
          order: 0,
          description: "Battery",
          batPercentRemaining: battery === undefined ? null : battery * 2,
          batChargeLevel: toBatChargeLevel(battery ?? 100),
          batReplaceability: PowerSource.BatReplaceability.NotReplaceable,
          batChargeState: toBatChargeState(state === "charging", battery),
        },
      },
      handlers: {
        rvcRunMode: {
          changeToMode: ({ newMode }) => this.changeRunMode(newMode),
        },
        rvcCleanMode: {
          changeToMode: ({ newMode }) => this.changeCleanMode(newMode),
        },
        rvcOperationalState: {
          pause: () => this.run("pause", () => this.device.pause()),
          resume: () => this.resume(),
          goHome: () =>
            this.run("goHome", () => this.device.activateCharging()),
        },
        serviceArea: {
          selectAreas: ({ newAreas }) => this.selectAreas(newAreas),
        },
        identify: {
          identify: () => this.run("identify", () => this.device.find()),
        },
      },
    };
  }

  /** Registers the accessory, and keeps its state in sync with the robot */
  public async register() {
    const accessory = this.build();
    this.log.info(
      `INF matter | Registering the Matter robot vacuum (${this.cleanModes.length} clean modes, ${this.areas.length} rooms). ` +
        `Pair it with its own code, shown in the Homebridge UI and logs.`
    );
    await this.matter.registerPlatformAccessories(PLUGIN_NAME, ACCESSORY_NAME, [
      accessory,
    ]);
    this.registered = true;

    this.subscriptions.add(
      this.deviceManager.stateChanged$
        .pipe(
          // First, the robot's current state: Homebridge restores the cached one over build()'s
          startWith(undefined),
          // One at a time, in order: a later change must not be overwritten by an earlier one
          concatMap((change) =>
            change ? this.onStateChanged(change) : this.syncState()
          )
        )
        .subscribe()
    );
    this.subscriptions.add(
      this.deviceManager.errorChanged$
        .pipe(concatMap((error) => this.onErrorChanged(error)))
        .subscribe()
    );
    if (this.options.currentRoom$) {
      this.subscriptions.add(
        this.options.currentRoom$
          .pipe(concatMap((room) => this.onCurrentRoom(room)))
          .subscribe()
      );
    }
  }

  /**
   * Sends the robot's current state, the clean modes, and the rooms (keeping the selection, see {@link restoreAreas}). When Homebridge restores a cached accessory, the
   * cached attributes replace the ones of {@link build}: e.g. a run mode left in "Cleaning" (Apple Home then says it
   * will continue cleaning later, and doesn't let you change the clean mode). The clean modes are sent too, in case.
   * The robot's state only reaches Matter when it changes, so it may never fix itself while the robot is docked.
   */
  private async syncState() {
    const { clusters = {} } = this.build();
    const { rvcCleanMode, serviceArea, powerSource } = clusters as Record<
      string,
      Record<string, unknown>
    >;
    await this.update("rvcCleanMode", {
      supportedModes: rvcCleanMode.supportedModes,
      currentMode: rvcCleanMode.currentMode,
    });
    const state = `${this.deviceManager.property("state") ?? ""}`;
    const currentArea = await this.restoreAreas(state);
    await this.update("serviceArea", {
      supportedAreas: serviceArea.supportedAreas,
      selectedAreas: this.selectedAreas,
      currentArea,
    });
    await this.updateOperationalState(state);
    await this.update("powerSource", {
      batPercentRemaining: powerSource.batPercentRemaining,
      batChargeLevel: powerSource.batChargeLevel,
      batChargeState: powerSource.batChargeState,
    });
  }

  /**
   * The rooms selected before a restart: Homebridge caches the selection (and the room it was in), but the plugin starts
   * with none (cleaning everywhere, while the controller still shows the rooms). Only the rooms that still exist are
   * kept. During a cleaning session, they're also the rooms to resume (a guess: the selection it started with).
   *
   * @param state The robot's state
   * @returns The room it was in, during a cleaning session (otherwise `null`)
   */
  private async restoreAreas(state: string): Promise<number | null> {
    let cached: Record<string, unknown> | undefined;
    try {
      cached = await this.matter.getAccessoryState?.(this.uuid, "serviceArea");
    } catch (error) {
      this.log.debug(
        `DEB matter | Failed to read the selected rooms: ${error}`
      );
    }
    const known = (areaId: unknown) =>
      this.areas.some((area) => area.areaId === areaId);
    const selected = Array.isArray(cached?.selectedAreas)
      ? (cached.selectedAreas as number[]).filter(known)
      : [];
    this.selectedAreas = [...selected];
    const inSession = this.inSession(state);
    this.sessionActive = inSession;
    if (inSession) {
      this.activeAreas = this.areasToClean.map(({ areaId }) => areaId);
    }
    return inSession && known(cached?.currentArea)
      ? (cached?.currentArea as number)
      : null;
  }

  /**
   * Whether a cleaning session is in progress: not only while cleaning or paused, also while the robot washes its mop
   * or goes back to the dock mid-session. The rooms to resume and the room it's in are kept until it ends.
   *
   * @param state The robot's state
   */
  private inSession(state: string): boolean {
    const operationalState = toOperationalState(state, this.batteryLevel);
    if (
      operationalState === OperationalState.Running ||
      operationalState === OperationalState.Paused
    ) {
      return true;
    }
    return (
      hasCleaningTask(this.deviceManager.property("cleaningMode")) ??
      (operationalState !== undefined && SESSION_STATES.has(operationalState))
    );
  }

  public stop() {
    this.subscriptions.unsubscribe();
  }

  private get device() {
    return this.deviceManager.device;
  }

  private get batteryLevel(): number | undefined {
    const level = this.deviceManager.property<number>("batteryLevel");
    return typeof level === "number" ? level : undefined;
  }

  private get currentCleanMode(): number | undefined {
    return findCleanMode(
      this.cleanModes,
      this.deviceManager.property<number>("fanSpeed"),
      this.deviceManager.property<number>("waterBoxMode"),
      this.deviceManager.property<number>("mopRoute")
    )?.mode;
  }

  /**
   * Runs a command from the controller. Errors are logged and rethrown: Homebridge reports them to the controller.
   */
  private async run(name: string, command: () => Promise<unknown>) {
    this.log.info(`ACT matter | ${name}`);
    try {
      await this.deviceManager.ensureDevice(name);
      await command();
    } catch (error) {
      this.log.error(`ERR matter | ${name} failed`, error);
      throw error;
    }
  }

  private async changeRunMode(newMode: number) {
    if (newMode === RunMode.Idle) {
      await this.run("stop and go to the dock", () =>
        this.device.activateCharging()
      );
      return;
    }
    if (newMode !== RunMode.Cleaning) {
      throw new this.matter.status.ConstraintError(
        `Unknown run mode ${newMode}`
      );
    }
    const areas = this.areasToClean;
    if (areas.length === 0) {
      this.activeAreas = [];
      await this.run("clean everywhere", () => this.device.activateCleaning());
      this.startedHere = true;
      return;
    }
    const names = areas.map(({ name }) => name).join(", ");
    await this.run(`clean ${names}`, () =>
      this.device.cleanRooms(toDeviceRoomIds(areas))
    );
    this.activeAreas = areas.map(({ areaId }) => areaId);
    this.startedHere = true;
    // Until the Xiaomi Cloud tells which room it's in: the first one
    if (this.currentRoom === undefined) {
      await this.update("serviceArea", { currentArea: this.activeAreas[0] });
    }
  }

  private async resume() {
    const areas = this.areas.filter(({ areaId }) =>
      this.activeAreas.includes(areaId)
    );
    const { device } = this;
    if (areas.length > 0 && supports(device, "resumeCleanRooms")) {
      await this.run("resume the room cleaning", () =>
        device.resumeCleanRooms(toDeviceRoomIds(areas))
      );
    } else {
      await this.run("resume", () => device.activateCleaning());
    }
    this.startedHere = true;
  }

  private async changeCleanMode(newMode: number) {
    const cleanMode = this.cleanModes.find(({ mode }) => mode === newMode);
    if (!cleanMode) {
      throw new this.matter.status.ConstraintError(
        `Unknown clean mode ${newMode}`
      );
    }
    const { fan, water, mop } = cleanMode.levels;
    await this.run(`clean mode "${cleanMode.label}"`, async () => {
      const { device } = this;
      // The robot's own preset (e.g. SmartPlan): the three settings at once
      if (
        fan !== undefined &&
        water !== undefined &&
        mop !== undefined &&
        supports(device, "setCleanMotorMode")
      ) {
        await device.setCleanMotorMode({
          fanSpeed: fan,
          waterBoxMode: water,
          mopRoute: mop,
        });
        return;
      }
      if (fan !== undefined) await device.changeFanSpeed(fan);
      if (water !== undefined && supports(device, "setWaterBoxMode")) {
        await device.setWaterBoxMode(water);
      }
    });
  }

  private async selectAreas(newAreas: number[]) {
    const unknown = newAreas.filter(
      (areaId) => !this.areas.some((area) => area.areaId === areaId)
    );
    if (unknown.length > 0) {
      throw new this.matter.status.ConstraintError(
        `Unknown areas: ${unknown.join(", ")}`
      );
    }
    this.log.info(
      `INF matter | Selected rooms: ${
        newAreas.length === 0
          ? "everywhere"
          : this.areas
              .filter(({ areaId }) => newAreas.includes(areaId))
              .map(({ name }) => name)
              .join(", ")
      }`
    );
    this.selectedAreas = [...newAreas];
  }

  private async resetSelectedAreas(reason: string) {
    if (this.selectedAreas.length === 0) return;
    this.log.info(`INF matter | Selected rooms: everywhere (${reason})`);
    this.selectedAreas = [];
    await this.update("serviceArea", { selectedAreas: [] });
  }

  /** The selected areas, in the robot's order. All of them (or none) means everywhere. */
  private get areasToClean(): Area[] {
    const selected = this.areas.filter(({ areaId }) =>
      this.selectedAreas.includes(areaId)
    );
    return selected.length === this.areas.length ? [] : selected;
  }

  private async onStateChanged({ key, value }: StateChangedEvent) {
    switch (key) {
      case "state":
        await this.updateOperationalState(`${value}`);
        break;
      // The task flag can change without the state, e.g. a session cancelled while recharging mid-session
      case "cleaningMode":
        await this.updateSession(
          `${this.deviceManager.property("state") ?? ""}`
        );
        break;
      case "batteryLevel": {
        const level = Number(value);
        await this.update("powerSource", {
          batPercentRemaining: level * 2,
          batChargeLevel: toBatChargeLevel(level),
          batChargeState: toBatChargeState(
            this.deviceManager.property("state") === "charging",
            level
          ),
        });
        break;
      }
      case "fanSpeed":
      case "waterBoxMode":
      case "mopRoute": {
        const mode = this.currentCleanMode;
        if (mode !== undefined) {
          await this.update("rvcCleanMode", { currentMode: mode });
        }
        break;
      }
    }
  }

  private async updateOperationalState(state: string) {
    const battery = this.batteryLevel;
    // An unknown state (reported by the device manager): not cleaning, so the controller doesn't keep the previous
    // state (e.g. "cleaning the mop") and lock its controls
    const operationalState =
      toOperationalState(state, battery) ?? OperationalState.Stopped;
    const running =
      operationalState === OperationalState.Running ||
      operationalState === OperationalState.Paused;
    await this.update("rvcOperationalState", { operationalState });
    await this.update("rvcRunMode", {
      currentMode: running ? RunMode.Cleaning : RunMode.Idle,
    });
    await this.update("powerSource", {
      batChargeState: toBatChargeState(state === "charging", battery),
    });
    // After the updates: node-miio sets the task flag after the state, in the same poll
    await this.updateSession(state);
  }

  /**
   * Once the cleaning session ends: no rooms to resume, nor a room it's in. Not when it only washes its mop or goes
   * back to the dock mid-session: the rooms would be lost when it resumes (a full cleaning, and Apple Home shows
   * "Preparing" without the room).
   *
   * The selected rooms are reset too (everywhere), when the session ends, and when one starts from elsewhere (e.g. the
   * robot's app): the controller would otherwise show the rooms of its last cleaning. The robot doesn't tell which rooms
   * the app sent.
   *
   * @param state The robot's state
   */
  private async updateSession(state: string) {
    const inSession = this.inSession(state);
    if (inSession !== this.sessionActive) {
      this.sessionActive = inSession;
      const startedHere = this.startedHere;
      this.startedHere = false;
      if (!inSession) {
        await this.resetSelectedAreas("the cleaning ended");
      } else if (!startedHere) {
        this.activeAreas = [];
        await this.resetSelectedAreas("a cleaning started from elsewhere");
      }
    }
    if (inSession) return;
    this.activeAreas = [];
    if (this.currentRoom === undefined) {
      await this.update("serviceArea", { currentArea: null });
    }
  }

  private async onErrorChanged(error: ErrorChangedEvent) {
    if (!error) {
      await this.update("rvcOperationalState", {
        operationalError: { errorStateId: ErrorState.NoError },
      });
      // Back to what the robot is doing (the state may not change when the error is cleared)
      await this.updateOperationalState(
        `${this.deviceManager.property("state") ?? ""}`
      );
      return;
    }
    const errorStateId = toErrorStateId(this.deviceManager.model, error);
    await this.update("rvcOperationalState", {
      operationalState: OperationalState.Error,
      operationalError: {
        errorStateId,
        ...(error.description
          ? { errorStateDetails: `${error.description}`.slice(0, 64) }
          : {}),
      },
    });
  }

  private async onCurrentRoom(room: string | undefined) {
    this.currentRoom = room;
    const area = this.areas.find(({ room: { id } }) => `${id}` === room);
    await this.update("serviceArea", { currentArea: area?.areaId ?? null });
  }

  /** Updates the Matter state. Failures are logged: they must not stop the updates that follow. */
  private async update(cluster: string, attributes: Record<string, unknown>) {
    if (!this.registered) return;
    try {
      await this.matter.updateAccessoryState(this.uuid, cluster, attributes);
    } catch (error) {
      this.log.debug(
        `DEB matter | Failed to update ${cluster} ${JSON.stringify(attributes)}: ${error}`
      );
    }
  }
}
