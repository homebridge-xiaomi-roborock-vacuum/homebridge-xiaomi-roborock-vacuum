import fs from "node:fs";

import { resolveVacuumModes, vacuumModels } from "node-miio";
import { format } from "oxfmt";
import { describe, test, expect } from "vitest";

import {
  FIRMWARE_VARIANTS,
  renderSpeedsDoc,
  SPEEDS_DOC_URL,
  speedsDocUrl,
} from "./speeds_doc.js";

describe("docs/speeds-and-modes.md", () => {
  test("is up to date with the code (run `npm run docs:speeds` after changing the speeds or the clean modes)", async () => {
    const file = new URL("../../docs/speeds-and-modes.md", import.meta.url);
    // Formatted like `npm run docs:speeds` does (oxfmt with the repo's config)
    const {
      $schema: _,
      ignorePatterns: __,
      ...options
    } = JSON.parse(
      fs.readFileSync(new URL("../../.oxfmtrc.json", import.meta.url), "utf8")
    );
    const { code, errors } = await format(
      "speeds-and-modes.md",
      renderSpeedsDoc(),
      options
    );
    expect(errors).toEqual([]);
    expect(fs.readFileSync(file, "utf8")).toBe(code);
  });

  test("shows the HomeKit slider ranges and the Matter modes (e.g. the Saros 20's SmartPlan)", () => {
    const doc = renderSpeedsDoc();
    expect(doc).toContain("## roborock.vacuum.a296 — Roborock Saros 20 Neo");
    expect(doc.match(/^## dreame\.vacuum\.mc1808/gm)).toHaveLength(1);
    expect(doc).toMatch(
      /\| SmartPlan \| Auto, Vacuum, Mop \| 110 \| 209 \| 306 \|/
    );
    // The S5 changed its fan speeds with firmware 3.5.7
    expect(doc).toContain("**With firmware >=3.5.7**");
  });

  // The page lists the firmware variants from FIRMWARE_VARIANTS: they must match node-miio's table
  describe("firmware variants", () => {
    const fanSpeeds = (model: string, firmware?: string) =>
      JSON.stringify(resolveVacuumModes(model, firmware).fanSpeeds);
    const versionBefore = (version: string) => {
      const [major, minor, patch] = version.split(".").map(Number);
      return patch > 0
        ? `${major}.${minor}.${patch - 1}`
        : `${major}.${Math.max(minor - 1, 0)}.99`;
    };

    test.each(Object.entries(FIRMWARE_VARIANTS))(
      "%s changes its fan speeds at firmware %s",
      (model, firmware) => {
        expect(fanSpeeds(model, firmware)).not.toBe(
          fanSpeeds(model, versionBefore(firmware))
        );
      }
    );

    test("no other model changes its fan speeds with the firmware", () => {
      const changing = vacuumModels().filter(
        (model) => fanSpeeds(model) !== fanSpeeds(model, "99.0.0")
      );
      expect(changing).toEqual(Object.keys(FIRMWARE_VARIANTS));
    });
  });
});

describe("speedsDocUrl", () => {
  test("links to the model's section, which is in the page", () => {
    const page = renderSpeedsDoc();
    for (const model of ["roborock.vacuum.a65", "roborock.vacuum.zz99"]) {
      const url = speedsDocUrl(model);
      expect(url?.startsWith(`${SPEEDS_DOC_URL}#`)).toBe(true);
      // The index links to every section with the same anchor
      expect(page).toContain(`](${url?.slice(SPEEDS_DOC_URL.length)})`);
    }
    expect(speedsDocUrl("roborock.vacuum.a65")).toBe(
      `${SPEEDS_DOC_URL}#roborockvacuuma65--roborock-s7-max-ultra`
    );
    expect(speedsDocUrl("roborock.vacuum.zz99")).toBe(
      `${SPEEDS_DOC_URL}#other-models-default`
    );
  });

  test("other brands' modes come from node-miio: no section", () => {
    expect(speedsDocUrl("dreame.vacuum.p2008")).toBeUndefined();
  });
});
