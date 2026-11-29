# Settings page

[← Back to the README](../README.md)

The plugin's settings in the Homebridge UI (Plugins → Xiaomi Roborock Vacuum → Settings) come in three parts, top to
bottom: your accounts, the helpers, and your vacuums' settings. The accounts and the helpers only fill in the settings:
nothing changes until you click **Save**. Then restart Homebridge.

<!-- The screenshots come from the page's demo mode, with made-up accounts and vacuums: `npm run docs:screenshots` -->

## 1. Your accounts

Optional: log in to the app your vacuums are paired with to find them, and add them in one click. No need to look for
their tokens.

- **Xiaomi Cloud**, for the vacuums paired with the Mi Home (Xiaomi Home) app: scan a QR code with the app. See
  [Xiaomi Cloud](xiaomi-cloud.md).
- **Roborock app account**, for the vacuums paired with the Roborock app: Roborock emails you a code. See
  [Roborock app](roborock-app.md).

Your password is never needed. **Find my vacuums** lists the vacuums of the account: **Add** one (with its device ID, IP
and token, or its robot ID), or update its token. Next to its model, a note tells how well it's supported:

- **✓ Supported**: the plugin knows the model's fan speeds and water levels (the link shows them).
- **✓ Supported (its modes come from its MIoT spec)**: a newer model, driven by its spec from
  [miot-spec.org](https://home.miot-spec.com), which describes its modes.
- **◐ Should work, not confirmed on this model**: it gets its brand's default modes, which may differ. Try it, and tell
  us how it goes.
- **✕ Not supported yet**: request it (the link opens the issue form).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/main/images/settings/accounts-dark.png">
  <img src="https://raw.githubusercontent.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/main/images/settings/accounts-light.png" alt="Your accounts: the Xiaomi Cloud and Roborock logins side by side, and the vacuums of each account with how well their model is supported" width="600">
</picture>

**Vacuums in the old format** (`accessories`, before 1.0) show up above, if there are any: move them to the platform in
one click, with their options and child bridge, after a backup of the config. The Home app sees them as new
accessories: put them back in their rooms, and update your scenes and automations.

## 2. Helpers

Once logged in, the helpers fill in a vacuum's settings for you: pick a vacuum, choose what you want, and click its
**Use these** button.

- **The map** of a Roborock vacuum (from the Xiaomi Cloud, or the Roborock app account for the vacuums paired with it):
  click the rooms to name them (`rooms`, with **2x** / **3x** for the repeats), click to add "go to" spots
  (`goToSpots`), and drag to draw zones (`zones`). Spots and zones belong to the current map: pick them again if it's
  reset. See [Rooms, zones, spots, maps and scenes](rooms-and-zones.md).
- **Maps**: reads the robot's saved maps (its floors, or the backups of its last maps) and adds a switch per map you
  tick (`maps`). See [Maps](rooms-and-zones.md#maps).
- **Scenes**: lists the routines of the Roborock app, or the manual scenes of the Xiaomi Home app that use the robot,
  and adds a switch per scene you tick (`scenes`). See [Scenes of the app](rooms-and-zones.md#scenes-of-the-app).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/main/images/settings/map-dark.png">
  <img src="https://raw.githubusercontent.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/main/images/settings/map-light.png" alt="The map helper: the robot's map with its five rooms, the dock and the robot, and a name for each room" width="600">
</picture>

## 3. Your vacuums' settings

**Check a vacuum** connects to a vacuum with its settings (no need to save them first), and tells what the plugin makes
of it: whether it answers, its model and firmware, how well the model is supported, its state and battery, and whether
its current fan speed and water level are in the plugin's tables. If something looks wrong, **Copy the report** and
paste it in an issue: it leaves out the token, the IP, the serial number and the MAC.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/main/images/settings/check-dark.png">
  <img src="https://raw.githubusercontent.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/main/images/settings/check-light.png" alt="Check a vacuum: connected, its model and firmware, supported, charging at 100%, and its fan speed and water level in the plugin's tables, with the report to copy" width="600">
</picture>

Then come the settings of each vacuum. At the top, its name, how to reach it, and
[how it shows up](how-it-shows-up.md) in the Home app. It's reached in one of two ways:

- **Mi Home app (Xiaomi)**: its IP and token, its device ID, or all three (with the Xiaomi Cloud, the device ID keeps
  the IP and token up to date).
- **Roborock app**: its robot ID (no token needed).

The other options are grouped in sections, the most useful first: **Rooms and zones**; **Spots, maps and scenes**;
**Dock, water and mop**; **More switches and sensors**; **Do Not Disturb**; **Logging**. Click a section to open it. See
[Options](options.md) for each of them.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/main/images/settings/vacuum-dark.png">
  <img src="https://raw.githubusercontent.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/main/images/settings/vacuum-light.png" alt="A vacuum's settings: its name, the Mi Home app or the Roborock app to reach it, how it shows up in HomeKit, and its options in sections" width="600">
</picture>

## Trying the page without a robot

For contributors: `npm run docker:demo` runs a Homebridge whose settings page has made-up accounts, vacuums and map.
See [docker/README.md](../docker/README.md#demo-mode).
