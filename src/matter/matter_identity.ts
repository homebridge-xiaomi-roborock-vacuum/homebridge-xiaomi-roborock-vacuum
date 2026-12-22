import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

import type { Logger } from "../utils/logger.js";

/** A robot, as the config names it */
export interface RobotIdentity {
  name: string;
  /** Its device ID in the Xiaomi account, when configured */
  did?: string;
}

interface StoredIdentity extends RobotIdentity {
  /** What the Matter accessory's UUID is generated from */
  seed: string;
}

/** Writes to the same file, one at a time (the robots start at the same time) */
const queues = new Map<string, Promise<string>>();

/**
 * What a robot's Matter UUID is generated from. Matter controllers pair with that UUID, so it must not change.
 *
 * It used to be the `did` if configured, otherwise the name. Adding the `did` later (the Settings offer it once signed
 * in to the Xiaomi Cloud) published a new Matter accessory, while Apple Home kept the one it was paired with (#1232).
 * So the first seed of each robot is kept in `file`, and found again by its `did` or its name.
 *
 * @param file Where the seeds are kept (in Homebridge's storage folder)
 * @param robot The robot
 * @param log To report a file that can't be read or written (the robot then gets the seed it would get without it)
 * @returns The seed
 */
export function matterIdentity(
  file: string,
  robot: RobotIdentity,
  log: Pick<Logger, "warn">
): Promise<string> {
  const previous = queues.get(file) ?? Promise.resolve("");
  // It never rejects: a file it can't read or write gives the seed it would get without it
  const next = previous.then(() => resolveSeed(file, robot, log));
  queues.set(file, next);
  return next;
}

async function resolveSeed(
  file: string,
  robot: RobotIdentity,
  log: Pick<Logger, "warn">
): Promise<string> {
  const fallback = robot.did ?? robot.name;
  let stored: StoredIdentity[];
  try {
    stored = await readIdentities(file);
  } catch (error) {
    log.warn(
      `WAR matter | Failed to read ${file}, so the Matter accessory of "${robot.name}" may change if you add its did: ${error}`
    );
    return fallback;
  }

  const found = stored.find((entry) => sameRobot(entry, robot));
  if (found && found.name === robot.name && found.did === robot.did) {
    return found.seed;
  }
  const seed = found?.seed ?? fallback;
  const updated = [
    ...stored.filter((entry) => entry !== found),
    { ...robot, seed },
  ];
  try {
    await writeIdentities(file, updated);
  } catch (error) {
    log.warn(
      `WAR matter | Failed to write ${file}, so the Matter accessory of "${robot.name}" may change if you add its did: ${error}`
    );
  }
  return seed;
}

/**
 * The same robot: the same `did`, or the same name when one of them has no `did` (it was added later). A different
 * `did` with the same name is another robot.
 */
function sameRobot(entry: StoredIdentity, robot: RobotIdentity): boolean {
  if (entry.did && robot.did) {
    return entry.did === robot.did;
  }
  return entry.name === robot.name;
}

async function readIdentities(file: string): Promise<StoredIdentity[]> {
  let raw: string;
  try {
    raw = await readFile(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return [];
    }
    throw error;
  }
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) {
    throw new Error("it isn't a list");
  }
  return parsed.filter(
    (entry): entry is StoredIdentity =>
      typeof entry?.name === "string" &&
      typeof entry?.seed === "string" &&
      (entry.did === undefined || typeof entry.did === "string")
  );
}

/** Writes a new file and renames it, so a crash never leaves a half-written one */
async function writeIdentities(
  file: string,
  identities: StoredIdentity[]
): Promise<void> {
  await mkdir(dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  await writeFile(tmp, `${JSON.stringify(identities, null, 2)}\n`);
  await rename(tmp, file);
}
