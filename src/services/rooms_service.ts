import { Service } from "homebridge";
import { distinctUntilChanged, filter, firstValueFrom, map } from "rxjs";

import { ensureName } from "../utils/ensure_name.js";
import type { RoomMapping, TimerResponse } from "../utils/miio_responses.js";

import type { CloudService } from "./cloud_service.js";
import { PluginServiceClass } from "./plugin_service_class.js";
import { CoreContext } from "./types.js";

export interface RoomsConfig {
  cleanword: string;
  autoroom?: boolean | string[];
  rooms?: unknown;
  roomTimeout: number;
  /**
   * Internal (platform mode only): the rooms resolved in a previous run, used as a fallback when they
   * can't be retrieved from the device. When defined, the rooms are persisted automatically.
   */
  cachedRooms?: ResolvedRoom[];
}

export interface ResolvedRoom {
  id: string;
  name: string;
}

interface Room extends Service {
  roomId: string;
  /** How many times the switch cleans the room (1, or the room's `repeats`) */
  repeat: number;
}

/** The repeats Roborock accepts for room cleaning (like the app's cleaning passes) */
const VALID_REPEATS = [2, 3];

export class RoomsService extends PluginServiceClass {
  public readonly roomIdsToClean = new Set<string>();
  /** How many times each selected room is cleaned (by the switch that selected it) */
  private readonly roomRepeats = new Map<string, number>();

  /**
   * How many times to clean the selected rooms. The robot only takes one number for the whole run: the highest of the
   * selected switches wins.
   */
  public get repeat(): number {
    let repeat = 1;
    for (const id of this.roomIdsToClean) {
      repeat = Math.max(repeat, this.roomRepeats.get(id) ?? 1);
    }
    return repeat;
  }

  /**
   * The room IDs to send to the device: numeric IDs must be sent as numbers, otherwise some models (e.g. S5)
   * fail to start the room cleaning (#1032).
   */
  public get roomIdsForDevice(): Array<number | string> {
    return Array.from(this.roomIdsToClean, (id) =>
      /^\d+$/.test(`${id}`) ? Number(id) : id
    );
  }
  private readonly rooms: Record<string, Room> = {};
  /** The "clean the room N times" switches (`rooms[].repeats`) */
  private readonly repeatSwitches: Room[] = [];
  private roomTimeout = setTimeout(() => {}, 0);
  /** The rooms resolved from the device (when using `autoroom`) */
  public resolvedRooms: ResolvedRoom[] = [];

  constructor(
    coreContext: CoreContext,
    private readonly setCleaning: (clean: boolean) => Promise<void>,
    /** The Xiaomi Cloud (platform mode): the rooms of the robot's map, when the robot doesn't list them */
    private readonly cloud?: Pick<CloudService, "mapRoomIds" | "roomNames">
  ) {
    super(coreContext);
    if (this.config.rooms && this.config.autoroom) {
      throw new Error(`Both "autoroom" and "rooms" config options can't be used at the same time.\n
      Please, use "autoroom" to retrieve the "rooms" config and remove it when not needed.`);
    }

    if (this.config.rooms && !this.config.autoroom) {
      for (const i in this.config.rooms) {
        this.createRoom(
          this.config.rooms[i].id,
          this.config.rooms[i].name,
          this.config.rooms[i].repeats
        );
      }
    }

    // Declare services for rooms in advance, so HomeKit can create the switches
    if (this.config.autoroom && Array.isArray(this.config.autoroom)) {
      for (const i in this.config.autoroom) {
        // Index will be overwritten, when robot is available
        this.createRoom(i, this.config.autoroom[i]);
      }
    }
  }

  public async init() {
    this.deviceManager.stateChanged$
      .pipe(
        filter(({ key }) => key === "cleaning"),
        map(({ value }) => value === true),
        // The state poll re-emits `cleaning: false` every 30s while idle: only reset the selection
        // when the cleaning actually stops, or it'd be lost before `roomTimeout` fires (#1378).
        distinctUntilChanged(),
        filter((isCleaning) => !isCleaning)
      )
      .subscribe(() => {
        clearTimeout(this.roomTimeout);
        this.services.forEach((room) => {
          room.getCharacteristic(this.hap.Characteristic.On).updateValue(false);
        });
        this.roomIdsToClean.clear();
        this.roomRepeats.clear();
      });

    if (this.config.autoroom) {
      // Await for the device to be connected
      await firstValueFrom(this.deviceManager.deviceConnected$);

      try {
        if (Array.isArray(this.config.autoroom)) {
          await this.getRoomList();
        } else {
          await this.getRoomMap();
        }
      } catch {
        // Already logged by getRoomList/getRoomMap: fall back to the cached rooms (if any)
      }

      if (this.resolvedRooms.length === 0 && this.config.cachedRooms?.length) {
        this.log.info(
          `INF init | Using the rooms resolved in a previous run: ${JSON.stringify(
            this.config.cachedRooms
          )}`
        );
        this.applyCachedRooms(this.config.cachedRooms);
      }
    }
  }

  private applyCachedRooms(cachedRooms: ResolvedRoom[]) {
    for (const { id, name } of cachedRooms) {
      if (this.rooms[name]) {
        this.rooms[name].roomId = id;
      } else if (!Array.isArray(this.config.autoroom)) {
        this.createRoom(id, name);
      }
    }
    this.resolvedRooms = cachedRooms.filter(({ name }) => this.rooms[name]);
  }

  public get services(): Service[] {
    return [...Object.values(this.rooms), ...this.repeatSwitches];
  }

  /** The rooms with a switch, and their current IDs */
  public get roomList(): ResolvedRoom[] {
    return Object.entries(this.rooms).map(([name, room]) => ({
      id: room.roomId,
      name,
    }));
  }

  private createRoom(roomId: string, roomName: string, repeats?: unknown) {
    this.log.info(`INF createRoom | Room ${roomName} (${roomId})`);
    this.rooms[roomName] = this.createRoomSwitch(roomId, roomName, 1);

    for (const repeat of new Set(Array.isArray(repeats) ? repeats : [])) {
      if (!VALID_REPEATS.includes(repeat)) {
        this.log.warn(
          `WAR createRoom | Ignoring the repeat ${JSON.stringify(repeat)} of the room ${roomName}: it must be 2 or 3.`
        );
        continue;
      }
      this.repeatSwitches.push(
        this.createRoomSwitch(roomId, roomName, repeat as number)
      );
    }
  }

  private createRoomSwitch(roomId: string, roomName: string, repeat: number) {
    const switchName =
      repeat > 1
        ? `${this.config.cleanword} ${roomName} ${repeat}x`
        : `${this.config.cleanword} ${roomName}`;
    const subtype =
      repeat > 1 ? `roomService${roomId}x${repeat}` : `roomService${roomId}`;
    const room: Room = Object.assign(
      new this.hap.Service.Switch(switchName, subtype),
      { roomId, repeat }
    );

    ensureName(this.hap, room, switchName);

    room
      .getCharacteristic(this.hap.Characteristic.On)
      .onGet(() => this.getCleaningRoom(room))
      .onSet((newState) => this.setCleaningRoom(newState, room));
    return room;
  }

  private async getCleaningRoom(room: Room) {
    await this.deviceManager.ensureDevice("getCleaningRoom");
    return this.isSelected(room);
  }

  private isSelected(room: Room) {
    return (
      this.roomIdsToClean.has(room.roomId) &&
      (this.roomRepeats.get(room.roomId) ?? 1) === room.repeat
    );
  }

  private async setCleaningRoom<T>(state: T, room: Room) {
    await this.deviceManager.ensureDevice("setCleaning");
    const { roomId, repeat } = room;

    // Only bookkeeping (no device call): nothing here can throw
    if (
      state &&
      !this.deviceManager.isCleaning &&
      !this.deviceManager.isPaused
    ) {
      this.log.info(
        `ACT setCleaningRoom | Enable cleaning Room ID ${roomId}${repeat > 1 ? ` ${repeat} times` : ""}.`
      );
      // Delete then add, to maintain the correct order.
      this.roomIdsToClean.delete(roomId);
      this.roomIdsToClean.add(roomId);
      this.roomRepeats.set(roomId, repeat);
      // Only one switch per room: e.g. "Kitchen 2x" turns "Kitchen" off
      this.refreshRoomSwitches(roomId);
      this.checkRoomTimeout();
    } else if (
      !state &&
      !this.deviceManager.isCleaning &&
      !this.deviceManager.isPaused &&
      this.isSelected(room)
    ) {
      this.log.info(
        `ACT setCleaningRoom | Disable cleaning Room ID ${roomId}.`
      );
      this.roomIdsToClean.delete(roomId);
      this.roomRepeats.delete(roomId);
      this.checkRoomTimeout();
    }
  }

  private refreshRoomSwitches(roomId: string) {
    for (const room of this.services as Room[]) {
      if (room.roomId === roomId) {
        room
          .getCharacteristic(this.hap.Characteristic.On)
          .updateValue(this.isSelected(room));
      }
    }
  }

  private checkRoomTimeout() {
    if (this.config.roomTimeout > 0) {
      this.log.info(`ACT setCleaningRoom | Start timeout to clean rooms`);
      clearTimeout(this.roomTimeout);
      if (this.roomIdsToClean.size > 0) {
        this.roomTimeout = setTimeout(
          () => this.setCleaning(true),
          this.config.roomTimeout * 1000
        );
      }
    }
  }

  private async getRoomList() {
    await this.deviceManager.ensureDevice("getRoomList");

    try {
      const timers =
        (await this.deviceManager.device.getTimer()) as TimerResponse[];

      // Find specific timer containing the room order
      // Timer needs to be scheduled for 00:00 and inactive
      let leetTimer = timers.find(
        (x) => x[2][0].startsWith("0 0") && x[1] == "off"
      );
      if (typeof leetTimer === "undefined") {
        this.log.error(`getRoomList | Could not find a timer for autoroom`);
        throw new Error("Could not find a timer for autoroom");
      }

      let roomIds = (leetTimer[2][1][1].segments ?? "")
        .split(`,`)
        .map((x) => +x);
      this.log.debug(`getRoomList | Room IDs are ${roomIds}`);

      const autoroom: string[] = this.config.autoroom as string[];

      if (roomIds.length !== autoroom.length) {
        this.log.error(
          `getRoomList | Number of rooms in config does not match number of rooms in the timer`
        );
        throw new Error(
          "Number of rooms in config does not match number of rooms in the timer"
        );
      }
      let roomMap: ResolvedRoom[] = [];
      for (const [i, roomId] of roomIds.entries()) {
        // The timer's IDs have always been stored as numbers (the persisted rooms rely on it): keep them as they are
        const id = roomId as unknown as string;
        this.rooms[autoroom[i]].roomId = id;
        roomMap.push({ id, name: autoroom[i] });
      }
      this.resolvedRooms = roomMap;
      if (this.config.cachedRooms) {
        // Platform mode: the rooms are persisted automatically, no need to update the config
        this.log.info(
          `getRoomList | Resolved "rooms": ${JSON.stringify(roomMap)}`
        );
      } else {
        this.log.info(
          `getRoomList | Created "rooms": ${JSON.stringify(
            roomMap
          )}. Update your 'rooms' config, remove autoroom, and restart homebridge.`
        );
      }
    } catch (err) {
      this.log.error(`getRoomList | Failed getting the Room List.`, err);
      throw err;
    }
  }

  private async getRoomMap() {
    await this.deviceManager.ensureDevice("getRoomMap");

    try {
      const map = (await this.deviceManager.device.getRoomMap()) as RoomMapping;
      this.log.info(`INF getRoomMap | Map is ${map}`);
      const match = {
        did: this.config.did,
        ip: this.config.ip,
        token: this.config.token,
      };
      // Robots linked to the Xiaomi Home app may give its room IDs instead of names: the app names them
      const unnamed = map.some(
        ([, roomId]) =>
          this.deviceManager.roomName(roomId) === undefined &&
          /^\d+$/.test(`${roomId}`)
      );
      const homeNames =
        unnamed && this.cloud
          ? await this.cloud.roomNames(match)
          : new Map<string, string>();
      // Robots of a Roborock app account: the 2nd item is the ID of a room named in the app
      const named = map.map(([id, roomId]) => ({
        id,
        name:
          this.deviceManager.roomName(roomId) ??
          homeNames.get(`${roomId}`) ??
          roomId,
      }));
      if (named.length === 0 && this.cloud) {
        // Robots without room names (e.g. the S5): the rooms of their map in the Xiaomi Cloud, without names either
        const ids = await this.cloud.mapRoomIds(
          this.deviceManager.device,
          match
        );
        if (ids.length > 0) {
          this.log.info(
            `INF getRoomMap | Xiaomi Cloud: found ${ids.length} rooms in the robot's map: ${JSON.stringify(ids)}. Rename their switches in the Home app.`
          );
        }
        named.push(...ids.map((id) => ({ id: `${id}`, name: `Room ${id}` })));
      }
      for (const { id, name } of named) {
        this.createRoom(id, name);
      }
      this.resolvedRooms = named;
    } catch (err) {
      this.log.error(`ERR getRoomMap | Failed getting the Room Map.`, err);
      throw err;
    }
  }
}
