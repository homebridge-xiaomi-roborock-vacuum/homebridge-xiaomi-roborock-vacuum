import {
  chmod,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { matterIdentity } from "./matter_identity.js";

describe("matterIdentity", () => {
  const log = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };
  let dir: string;
  let file: string;

  beforeEach(async () => {
    vi.clearAllMocks();
    dir = await mkdtemp(join(tmpdir(), "matter-identity-"));
    file = join(dir, "plugin", "matter.json");
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  const stored = async () => JSON.parse(await readFile(file, "utf8"));

  test("a new robot gets its did, and it's kept", async () => {
    await expect(
      matterIdentity(file, { name: "Robot", did: "123" }, log)
    ).resolves.toBe("123");
    expect(await stored()).toEqual([
      { name: "Robot", did: "123", seed: "123" },
    ]);
  });

  test("a new robot without a did gets its name", async () => {
    await expect(matterIdentity(file, { name: "Robot" }, log)).resolves.toBe(
      "Robot"
    );
  });

  test("adding the did keeps the name (#1232)", async () => {
    await matterIdentity(file, { name: "Robot" }, log);
    await expect(
      matterIdentity(file, { name: "Robot", did: "123" }, log)
    ).resolves.toBe("Robot");
    expect(await stored()).toEqual([
      { name: "Robot", did: "123", seed: "Robot" },
    ]);
  });

  test("renaming a robot with a did keeps its seed", async () => {
    await matterIdentity(file, { name: "Robot", did: "123" }, log);
    await expect(
      matterIdentity(file, { name: "Kitchen robot", did: "123" }, log)
    ).resolves.toBe("123");
    expect(await stored()).toEqual([
      { name: "Kitchen robot", did: "123", seed: "123" },
    ]);
  });

  test("another did with the same name is another robot", async () => {
    await matterIdentity(file, { name: "Robot", did: "123" }, log);
    await expect(
      matterIdentity(file, { name: "Robot", did: "456" }, log)
    ).resolves.toBe("456");
  });

  test("robots starting at the same time are all kept", async () => {
    await Promise.all([
      matterIdentity(file, { name: "A" }, log),
      matterIdentity(file, { name: "B", did: "2" }, log),
      matterIdentity(file, { name: "C" }, log),
    ]);
    expect((await stored()).map(({ name }: { name: string }) => name)).toEqual([
      "A",
      "B",
      "C",
    ]);
  });

  test("a robot seen again gets the same seed, without writing the file", async () => {
    await matterIdentity(file, { name: "Robot" }, log);
    await writeFile(file, JSON.stringify([{ name: "Robot", seed: "kept" }]));
    await chmod(file, 0o400);
    await expect(matterIdentity(file, { name: "Robot" }, log)).resolves.toBe(
      "kept"
    );
    expect(log.warn).not.toHaveBeenCalled();
  });

  test("a file that isn't a list gives the seed it would get without it", async () => {
    await mkdir(join(dir, "plugin"));
    await writeFile(file, "{}");
    await expect(matterIdentity(file, { name: "Robot" }, log)).resolves.toBe(
      "Robot"
    );
    expect(log.warn).toHaveBeenCalledWith(
      expect.stringContaining("it isn't a list")
    );
  });

  test("a path it can't read as a file gives the seed it would get without it", async () => {
    await mkdir(file, { recursive: true });
    await expect(
      matterIdentity(file, { name: "Robot", did: "123" }, log)
    ).resolves.toBe("123");
    expect(log.warn).toHaveBeenCalledWith(
      expect.stringContaining("Failed to read")
    );
  });

  test("a file it can't read gives the seed it would get without it", async () => {
    await matterIdentity(file, { name: "Robot" }, log);
    await writeFile(file, "not json");
    await expect(
      matterIdentity(file, { name: "Robot", did: "123" }, log)
    ).resolves.toBe("123");
    expect(log.warn).toHaveBeenCalledWith(
      expect.stringContaining("Failed to read")
    );
    // Not overwritten: it may be fixed by hand
    expect(await readFile(file, "utf8")).toBe("not json");
  });

  test("a file it can't write still gives the seed", async () => {
    // Its folder can be read, but not written
    await mkdir(join(dir, "plugin"));
    await chmod(join(dir, "plugin"), 0o500);
    await expect(matterIdentity(file, { name: "Robot" }, log)).resolves.toBe(
      "Robot"
    );
    expect(log.warn).toHaveBeenCalledWith(
      expect.stringContaining("Failed to write")
    );
  });
});
