import { Logging } from "homebridge";
import { describe, test, expect, beforeEach, vi, type Mocked } from "vitest";

import { getLogger } from "./logger.js";

describe("getLogger", () => {
  let homebridgeLogger: Mocked<Logging> = Object.assign(
    {
      prefix: "test",
      error: vi.fn(),
      warn: vi.fn(),
      info: vi.fn(),
      debug: vi.fn(),
      log: vi.fn(),
    },
    vi.fn()
  ) as unknown as Mocked<Logging>;

  beforeEach(() => {
    vi.resetAllMocks();
  });

  test("it should create a new logger out of the Logging structure", () => {
    const logger = getLogger(homebridgeLogger, {});
    expect(logger).toMatchObject({
      debug: expect.any(Function),
      info: expect.any(Function),
      warn: expect.any(Function),
      error: expect.any(Function),
      setModel: expect.any(Function),
    });
  });

  test("it should return the logger as-is if log is already a logger", () => {
    const firstLogger = getLogger(homebridgeLogger, {});
    const secondLogger = getLogger(firstLogger, {});
    expect(secondLogger).toStrictEqual(firstLogger);
  });

  test.each(["debug", "info", "warn", "error"] as const)(
    "it should log %p messages by default",
    (level) => {
      const logSpy = vi.spyOn(homebridgeLogger, level);
      const logger = getLogger(homebridgeLogger, {});
      logger[level]("Test message");
      expect(logSpy).toHaveBeenCalledWith("[Model=unknown] Test message");
    }
  );

  test.each(["debug", "info", "warn", "error"] as const)(
    "it should log %p messages with a model set",
    (level) => {
      const logSpy = vi.spyOn(homebridgeLogger, level);
      const logger = getLogger(homebridgeLogger, {});
      logger.setModel("test-model");
      logger[level]("Test message");
      expect(logSpy).toHaveBeenCalledWith("[Model=test-model] Test message");
    }
  );

  describe("if debug === true", () => {
    test("it should log debug messages as info", () => {
      const logger = getLogger(homebridgeLogger, { debug: true });
      logger.debug("Test message", 1);
      expect(homebridgeLogger.info).toHaveBeenCalledWith(
        "[Model=unknown] [debug] Test message",
        1
      );
      expect(homebridgeLogger.debug).not.toHaveBeenCalled();
    });

    test("it wins over silent for debug messages, but info stays silenced", () => {
      const logger = getLogger(homebridgeLogger, { debug: true, silent: true });
      logger.debug("Debug message");
      logger.info("Info message");
      expect(homebridgeLogger.info).toHaveBeenCalledTimes(1);
      expect(homebridgeLogger.info).toHaveBeenCalledWith(
        "[Model=unknown] [debug] Debug message"
      );
    });
  });

  describe("if silent === true", () => {
    test.each(["debug", "info"] as const)(
      "it not should log %p messages",
      (level) => {
        const logSpy = vi.spyOn(homebridgeLogger, level);
        const logger = getLogger(homebridgeLogger, { silent: true });
        logger[level]("Test message");
        expect(logSpy).not.toHaveBeenCalled();
      }
    );

    test.each(["warn", "error"] as const)(
      "it should log %p messages",
      (level) => {
        const logSpy = vi.spyOn(homebridgeLogger, level);
        const logger = getLogger(homebridgeLogger, { silent: true });
        logger[level]("Test message");
        expect(logSpy).toHaveBeenCalledWith("[Model=unknown] Test message");
      }
    );
  });
});
