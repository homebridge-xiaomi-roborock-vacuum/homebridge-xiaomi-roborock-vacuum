import { API } from "homebridge";
import { describe, test, expect, beforeEach, vi, type Mocked } from "vitest";

import entrypoint from "./index.js";

describe("entrypoint", () => {
  let api: Mocked<API>;

  beforeEach(() => {
    api = {
      hap: {},
      registerAccessory: vi.fn(),
      registerPlatform: vi.fn(),
    } as unknown as Mocked<API>; // No need to mock everything for these tests

    expect(() => entrypoint(api)).not.toThrow();
  });

  test("should register the accessory", () => {
    expect(api.registerAccessory).toHaveBeenCalledWith(
      "homebridge-xiaomi-roborock-vacuum",
      "XiaomiRoborockVacuum",
      expect.any(Function)
    );
  });

  test("should register the platform", () => {
    expect(api.registerPlatform).toHaveBeenCalledWith(
      "homebridge-xiaomi-roborock-vacuum",
      "XiaomiRoborockVacuum",
      expect.any(Function)
    );
  });
});
