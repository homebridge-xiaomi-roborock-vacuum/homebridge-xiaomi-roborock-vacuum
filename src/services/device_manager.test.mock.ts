import { miio } from "../test.mocks.js";

import { vi } from "vitest";

vi.doMock("node-miio", () => miio.createMock());
