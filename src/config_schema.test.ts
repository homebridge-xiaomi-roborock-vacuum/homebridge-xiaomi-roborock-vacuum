import { describe, test, expect } from "vitest";

import schema from "../config.schema.json" with { type: "json" };

import { ACCESSORY_NAME } from "./constants.js";

type JsonSchema = {
  type?: string;
  properties?: Record<string, JsonSchema>;
  items?: JsonSchema;
};
type LayoutItem = string | { key?: string; items?: LayoutItem[] };

/** Resolves a layout key like `devices[].rooms[].id` to its schema definition */
function resolve(root: JsonSchema, key: string): JsonSchema | undefined {
  let current: JsonSchema | undefined = root;
  for (const part of key.split(".")) {
    const name = part.replace(/\[\]$/, "");
    current = current?.properties?.[name];
    if (part.endsWith("[]")) current = current?.items;
  }
  return current;
}

function layoutKeys(items: LayoutItem[]): string[] {
  return items.flatMap((item) =>
    typeof item === "string"
      ? [item]
      : [...(item.key ? [item.key] : []), ...layoutKeys(item.items ?? [])]
  );
}

describe("config.schema.json", () => {
  test("is registered as a singular platform", () => {
    expect(schema.pluginAlias).toBe(ACCESSORY_NAME);
    expect(schema.pluginType).toBe("platform");
    expect(schema.singular).toBe(true);
  });

  test("every layout key exists in the schema", () => {
    const keys = layoutKeys(schema.layout as LayoutItem[]);
    expect(keys.length).toBeGreaterThan(20);
    const missing = keys.filter((key) => !resolve(schema.schema, key));
    expect(missing).toEqual([]);
  });

  test("every device property is in the layout", () => {
    const keys = new Set(layoutKeys(schema.layout as LayoutItem[]));
    const properties = Object.keys(
      schema.schema.properties.devices.items.properties
    );
    // Fields intentionally hidden from the UI
    const hidden = ["disableCareServices"];
    const missing = properties.filter(
      (name) => !keys.has(`devices[].${name}`) && !hidden.includes(name)
    );
    expect(missing).toEqual([]);
  });

  test("a vacuum's options are in sections, after its connection fields", () => {
    const [devices] = schema.layout as Array<{
      items: Array<{ items: LayoutItem[] }>;
    }>;
    const items = devices.items[0].items;
    const top = items.filter(
      (item) =>
        typeof item === "string" ||
        (item as { type?: string }).type !== "fieldset"
    );
    // The name, the connection (IP, token, device ID, robot ID) and how it shows up in HomeKit
    expect(layoutKeys(top)).toEqual([
      "devices[].name",
      "devices[].ip",
      "devices[].token",
      "devices[].did",
      "devices[].duid",
      "devices[].serviceType",
    ]);
    const sections = items.filter((item) => !top.includes(item)) as Array<{
      title: string;
      expandable?: boolean;
    }>;
    // By relevance: the rooms and zones first
    expect(sections[0].title).toBe("Rooms and zones");
    expect(sections.every((section) => section.expandable)).toBe(true);
  });

  test("waterBox has no default, so it can be auto-detected", () => {
    expect(
      schema.schema.properties.devices.items.properties.waterBox
    ).not.toHaveProperty("default");
  });
});
