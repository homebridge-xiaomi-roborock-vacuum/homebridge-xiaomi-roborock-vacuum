import { BehaviorSubject } from "rxjs";
import { vi, type Mocked } from "vitest";

import { ProductInfo } from "./product_info.js";

export type ProductInfoMock = Mocked<ProductInfo>;

export const createProductInfoMock = (): ProductInfoMock => {
  const productInfoMock: Mocked<Pick<ProductInfo, keyof ProductInfo>> = {
    init: vi.fn(),
    services: [],
    firmware: "test",
    firmware$: new BehaviorSubject<string | undefined>("test"),
  };

  return productInfoMock as ProductInfoMock;
};
