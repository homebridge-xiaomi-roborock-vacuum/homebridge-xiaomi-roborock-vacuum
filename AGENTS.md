# AGENTS.md

Guidance for AI coding agents (and humans) working on `homebridge-xiaomi-roborock-vacuum`.

## Context

- Homebridge plugin that exposes Xiaomi / Roborock vacuums (paired in the Mi Home app) to HomeKit.
  The same author maintains a Matter alternative: [matterbridge-xiaomi-roborock](https://github.com/afharo/matterbridge-xiaomi-roborock).
- The device protocol lives in [node-miio](https://github.com/afharo/node-miio). Protocol and per-model fixes belong **there**:
  this plugin should only translate between node-miio and HomeKit.
- **The maintainer no longer owns any of the supported models** (see [#1232](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/1232)).
  Every behavioural change must be covered by unit tests, and be validated by users on a beta release.

## Branches and PRs

- `main` is the only branch: it includes the v1 work (registered as a _platform_, #1037). The old `next` branch was merged into it.
- PRs come from the maintainer's fork (`origin`) into the org repo (`upstream`).
- Label every PR when creating it: `enhancement`, `bug`, `dependencies` (and `New Model` when adding a device).
  This repo has no `documentation` label.
- Releases: a "Prepare for vX.Y.Z" commit with the CHANGELOG, then `npm version <patch|minor|major>` (it creates the commit and the tag).

## Commands

```sh
npm ci
npm run lint    # oxlint (.oxlintrc.json) + oxfmt --check (.oxfmtrc.json, sorts imports); lint:fix fixes
npm test        # vitest (not type-checked: `npm run build` is)
npm run build   # tsc (type-checks everything, tests included)
npm run docker  # a real Homebridge (UI on :8581) running this working copy, see docker/README.md
npm run docker:demo       # the settings page with made-up accounts, vacuums and map (UI on :8583)
npm run docs:screenshots  # regenerates images/settings/ from the demo (needs Docker and Chrome)
node dist/bin/miio-vacuum.js --help   # the CLI is a thin wrapper around node-miio's
```

## Layout

- `src/index.ts`: registers the plugin both as a platform (recommended) and as a legacy accessory. `src/homebridge_entities/`: the HomeKit entities (`platform.ts`, `platform_accessory.ts`, `accessory.ts`).
- `src/services/device_manager.ts`: connects with `miio.device({ address, token })` from node-miio, polls the state and emits changes.
  - `device.matches("type:vacuum")`: node-miio spells the vacuum type `vacuum` (it was `vaccuum` before 0.15.0).
  - `reportedModes`: fan speeds / water levels from node-miio (`device.fanSpeeds()` / `waterBoxModes()`), loaded once after connecting.
- `src/services/*`: one HomeKit service each (main fan/switch, battery, dock, rooms, zones, water box, care…).
- `src/matter/`: `serviceType: "vacuum"` (platform only, Homebridge's Matter API `api.matter`). `MatterVacuum` registers a
  Matter Robotic Vacuum Cleaner on every start (Homebridge publishes it on its own Matter server, with its own pairing code,
  as Apple Home requires): run/clean modes, rooms (service areas), battery, errors. The HomeKit accessory then only keeps the
  extras Matter doesn't cover (`EXTRA_SERVICES_IN_VACUUM_MODE` in `accessory.ts`), and isn't registered without them.
  - `api.matter.types` (Homebridge 2.5) only exports `RvcOperationalState`: the Matter values are in `src/matter/constants.ts`.
  - `skipArea` isn't supported: Homebridge answers it with matter.js's base implementation, which always fails.
  - Matter rejects rooms with an empty or a repeated name (`toAreas` renames them).
- `src/utils/find_speed_modes.ts`: the fan speeds and water levels come from node-miio. The models in its table
  (`vacuumModels()`) use `resolveVacuumModes(model, firmware)`; any other model uses `reportedModes` (e.g. its MIoT spec),
  or its brand's defaults. The plugin only adds an "Off" -1 speed (which stops the cleaning) and the HomeKit slider levels
  (proportional). **Add or fix a model's speeds in node-miio, not here**: a snapshot test pins what each model gets.
  The cleaning states come from node-miio too (`isCleaningState`), and so does what each state means
  (`vacuumActivity`: one per Matter operational state, used by `toOperationalState`). Don't match state names here:
  node-miio reports one of its `VACUUM_STATES`, or `unknown-<code>` (the device manager warns about those, with a
  pre-filled issue link, and Matter shows them as stopped). Translate new statuses in node-miio.
- The settings page's demo mode (`XRV_UI_DEMO=1`, `src/homebridge-ui/demo_deps.ts`) replaces the accounts, vacuums,
  map and robot with made-up ones. After changing the page, run `npm run docs:screenshots` and check the images in
  `images/settings/` (used by `docs/settings-page.md` and the README).
- `docs/speeds-and-modes.md` is generated from the code (`src/docs/speeds_doc.ts`): run `npm run docs:speeds` after
  changing the fan speeds, water levels or Matter clean modes. A test fails while it's out of date.
- The plugin is an ES module (`"type": "module"`, Homebridge loads it with `import()`): relative imports end in `.js`,
  JSON imports need `with { type: "json" }`, and there is no `__dirname` (use `new URL("...", import.meta.url)`).
- node-miio ships its own types (since 0.5.0). The device is a `VacuumDevice` (union of node-miio's vacuum classes): only their
  shared API is available. Guard the class-specific methods (dust collection, zones, go-to, water box, mop wash/dry…) with
  `supports(device, "method")` (`src/utils/supports.ts`): it narrows the type and logs instead of crashing on other models.
  `src/utils/miio_responses.ts` types the legacy Roborock responses that node-miio returns untyped (room mapping, timers).
- `errorChanged` emits `{ id, description }` (`id` is a number for Roborock), and `null` when the error is cleared.
- State names come from node-miio. Notably for Roborock: state 2 = `sleeping`, 3 = `idle` (previously `waiting`), 100 = `fully-charged`.

## Tests

- `src/test.mocks.ts` mocks the node-miio device. `src/services/device_manager.test.mock.ts` mocks the `node-miio` module (`vi.doMock`).
- Import the test API from `vitest` (no globals). Vitest differs from Jest in a few ways the tests rely on:
  - A mock called with `new` (the plugin's classes, node-miio's `RoborockWebApi`…) needs a `function` implementation:
    not an arrow function, nor `mockReturnValue`.
  - `vi.resetAllMocks()` makes a `vi.spyOn` spy call the real method again (Jest's returned `undefined`): stub it again.
  - A spy on a module object (`vi.spyOn(os, …)`) doesn't reach a named import (`import { networkInterfaces }`): `vi.mock` the module.
  - No `done` callbacks: return a promise.

## Dependencies

- `.npmrc` exempts `node-miio` from any `min-release-age` cooldown (`min-release-age-exclude`), so new betas can be picked up right away.
  Every other package still follows the cooldown.

## Licensing

MIT. Don't copy code from GPL projects (e.g. python-miio). Use them as behavioural references only.
