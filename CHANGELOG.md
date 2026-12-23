# Changelog

## Next

## 1.14.2

- [Bug] Matter (`"serviceType": "vacuum"`): the robot's error 54 (the mop holder is missing, seen on a Saros 20) now shows as "mop pad missing" in Apple Home instead of a generic error. node-miio `0.25.1` ([#1411](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1411)).

## 1.14.1

- [Bug] Matter (`"serviceType": "vacuum"`): adding the robot's `did` (the settings offer it once signed in to the Xiaomi Cloud) no longer creates a new accessory that needs pairing again in Apple Home. The plugin now keeps each robot's first Matter identity in Homebridge's storage folder ([#1409](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1409)).

## 1.14.0

- [Feature] Xiaomi Cloud (`cloud` option): when a Mi Home robot doesn't answer on the local network (some routers drop UDP between networks, e.g. guest networks or VLANs on a FRITZ!Box), its commands go through the Xiaomi Cloud, and back to the local network once the robot answers there again. The logs say when it switches. node-miio `0.25.0` ([afharo/node-miio#149](https://github.com/afharo/node-miio/pull/149), [#444](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/444), [#712](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/712)).

## 1.13.1

- [Bug] `waterTankEmpty`: the sensor never detected an empty tank on robots with a mop-washing dock (e.g. the Roborock S8 Pro Ultra and Saros 20). Their docks don't report a water shortage: they report a dock error and the dock's status instead, which the sensor now follows too. After a refill, it clears once the dock uses water again (e.g. when the robot comes back to wash its mop), like the warning in the Roborock app. node-miio `0.24.1` ([afharo/node-miio#145](https://github.com/afharo/node-miio/pull/145), [#1374](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/1374)).

## 1.13.0

- [Feature] Matter (`"serviceType": "vacuum"`): the rooms selected in the controller go back to everywhere once the cleaning ends, instead of staying selected for good. A cleaning started from the robot's app resets them too: Apple Home showed it as a cleaning of the rooms of its last one (the robot doesn't tell which rooms the app sent) ([#1395](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1395)).
- [Bug] Matter (`"serviceType": "vacuum"`): when the robot washed its mop (or went back to the dock to recharge) in the middle of a room cleaning, the plugin took it as the end of the cleaning. It forgot the rooms, so resuming from the controller cleaned everywhere, and the room it was in was cleared (Apple Home showed "Preparing"). They're now kept until the cleaning ends, as the robot's task flag (`in_cleaning`) tells, or, without it, until it's back at the dock. node-miio `0.24.0` ([#1394](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1394)).

## 1.12.1

- [Bug] Matter (`"serviceType": "vacuum"`): Apple Home listed the quiet fan speeds (Quiet, Silent) twice, as "Low Noise" and "Night". Apple Home shows a clean mode per tag, so each speed now has a single one: LowNoise ([#1232](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/1232)).
- [Docs] Matter: when only the robot vacuum is wanted, turn off HAP on the child bridge too, so its HomeKit bridge stops showing up in the Home app's nearby accessories ([#1232](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/1232)).

## 1.12.0

- [Feature] Robots linked to the Xiaomi Home app that report its room IDs instead of names (e.g. the Roborock S6 Pure answers `get_room_mapping` with `[[16,"990001105814"],…]`): the rooms the settings page fills in and `"autoroom": true` (with the Xiaomi Cloud) now take the names of the Xiaomi Home app's rooms. The Roborock app's names still win. node-miio `0.23.0` ([#1389](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1389), [#1388](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1388)).
- [Feature] `"autoroom": true` with the Xiaomi Cloud: the robots that don't list their rooms (e.g. the Roborock S5) get the rooms of their map, as switches named "Room 16", "Room 17"… to rename in the Home app ([#1386](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1386)).
- [Feature] Roborock S8 Pro Ultra (`roborock.vacuum.a70`): water levels (Off, Light, Medium, High, Custom), and fan speed 105 is now "Mop" (mop only, no suction) instead of "Soft", like the other S7/S8 robots. node-miio `0.22.0` ([#1384](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1384), [afharo/node-miio#131](https://github.com/afharo/node-miio/pull/131), [#1374](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/1374)).

## 1.11.2

- [Bug] Rooms with `roomTimeout`: turning on a room switch could start a full cleaning instead. The periodic state poll cleared the room selection while the robot was idle, so when the timeout fired there were no rooms left. The selection is now only cleared when a cleaning actually stops ([#1381](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1381), [#1378](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/1378)).
- [Bug] `dock: true` together with another occupancy sensor (`errorSensor`, `maintenanceSensor`, `cleaningSensor` or `waterTankEmpty`) made the vacuum's accessory fail to initialize (`Cannot add a Service with the same UUID…`). The dock sensor now has its own subtype. If you only used the dock sensor, it's re-created once after the update: set up any automation that uses it again ([#1382](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1382), [#1373](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/1373)).

## 1.11.1

- [Bug] Matter (`"serviceType": "vacuum"`): with Homebridge 2.5.1, changing the clean mode (fan speed, water level) while the robot was cleaning failed. The robot vacuum now tells Homebridge and the Matter controllers that it can change mode mid-run ([#1379](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1379)).
- [Bug] Settings page, dark mode: the support notes of the listed vacuums and the marks of **Check a vacuum** were too dark to read on Homebridge's dark background ([#1361](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1361)).
- [Chore] The settings page's docs, with screenshots of each part (light and dark), and the page's **demo mode**
  (`npm run docker:demo`): made-up accounts, vacuums and map, to try the page without an account or a robot. The
  screenshots are taken from it (`npm run docs:screenshots`) ([#1360](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1360)).

## 1.11.0

- [Feature] Settings page: **Check a vacuum** connects to a configured vacuum and tells what the plugin makes of it: whether it answers with its settings (with hints when it doesn't), its model and firmware, how well that model is supported, and whether its current fan speed and water level are in the plugin's tables. A report (without the token, IP, serial number or MAC) is ready to copy into an issue ([#1357](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1357)).
- [Feature] Settings page in 3 parts: **1. Your accounts** (the Xiaomi Cloud and Roborock logins side by side), **2. Helpers** (they fill in your vacuums' settings; until you log in, a hint says how to use them) and **3. Your vacuums' settings** (the form) ([#1356](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1356)).
- [Feature] Settings page: each vacuum's options are grouped in sections, most useful first: Rooms and zones; Spots, maps and scenes; Dock, water and mop; More switches and sensors; Do Not Disturb; Logging. The name, connection and how it shows up in HomeKit stay at the top, with the connection split in its two options: the Mi Home app (IP and token, or device ID) or the Roborock app (robot ID) ([#1355](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1355)).
- [Feature] Settings page: the vacuums found in your Xiaomi or Roborock account show how well their model is supported: supported (with a link to its fan speeds), supported from its MIoT spec, should work (not confirmed on that model), or not supported yet (with a link to request it). node-miio `0.21.0` (`modelSupport()`) ([#1354](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1354), [afharo/node-miio#91](https://github.com/afharo/node-miio/pull/91)).

## 1.10.2

- [Bug] Roborock app account: logging in from a phone failed with `Login failed: Ask for a code first.` Homebridge restarts the settings page's server when its connection drops (e.g. switching to the mail app to read the code), and the code request was lost. The page now keeps it. node-miio `0.20.0` ([#1350](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1350), [afharo/node-miio#89](https://github.com/afharo/node-miio/pull/89)).

## 1.10.1

- [Chore] node-miio `0.19.1`: robots connected without a token (or before it's known) at different addresses no longer get mixed up, and a few smaller fixes. `1.10.0` already installed it on new installs, but could keep `0.19.0` on the ones that updated before it was out ([afharo/node-miio#86](https://github.com/afharo/node-miio/pull/86)).

## 1.10.0

- [Bug] Dust collection switch: it only starts emptying the dust bin while the robot is on the dock (charging or fully charged). It was sent in any state, even while cleaning. Away from the dock, the switch now turns back off ([#1343](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1343)).
- [Bug] Logs: no more stray `}` in `Set cleaning to …` ([#1345](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1345)).
- [Chore] The plugin is an ES module now, like node-miio `0.19.0`. Nothing changes for users ([#1338](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1338), [afharo/node-miio#81](https://github.com/afharo/node-miio/pull/81)).
- [Chore] Tests: coverage from 89.7% to 97.6% of the lines, and error handling that could never run removed ([#1342](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1342), [#1344](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1344)).

## 1.9.0

- [Feature] **Room switches in their own rooms**: on the platform, each room switch (and its 2x / 3x repeats) is an accessory of its own, so you can put it in its room in the Home app. **After updating**, the room switches show up as new accessories in the bridge's default room: move them to their rooms, and update the scenes and automations that used them. The old `accessories` format keeps them inside the vacuum. With `"serviceType": "vacuum"`, the rooms are in the Matter vacuum, and Siri understands them ([#467](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/discussions/467), [#1336](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1336)).

## 1.8.0

- [Feature] **Map switches** (`maps`): a switch per saved map, to load it before a cleaning (e.g. in an automation). Use it for one map per floor, each with its own rooms and no-go zones, or to go back to an older map when the robot learned a closed door as a wall. Robots with multi-floor maps load a floor. The others (e.g. Roborock S5, S50) restore one of the backups of their last maps, when "Map saving" is on in the app. The settings page lists the robot's maps to pick them. node-miio `0.17.0` ([#393](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/393), [#582](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/582), [#1332](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1332), [afharo/node-miio#79](https://github.com/afharo/node-miio/pull/79)).
- [Feature] **Cleaning sensor** (`cleaningSensor`): an occupancy sensor detected while the robot cleans, so the Home app can notify you when it starts. Unlike the room sensors, it needs no account ([#447](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/447), [#1333](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1333)).
- [Feature] **Scenes of the app** (`scenes`): a switch per routine of the Roborock app, or per manual scene ("Tap to run") of the Xiaomi Home app that uses the robot. They run in the app's cloud, so a single run can clean several rooms one after the other, each with its own settings. The switch stays on while the robot works, so an automation can follow the end of the scene. Needs the Roborock app account or the Xiaomi Cloud. The settings page lists the scenes to pick them. node-miio `0.18.0` ([#777](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/777), [#1334](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1334), [afharo/node-miio#80](https://github.com/afharo/node-miio/pull/80)).
- [Chore] node-miio `0.16.0`: the plugin needs Node.js 22.13 or newer (it was 22.12; Node 24 and 26 are unchanged), and installs 80 packages instead of 140. The `miio-vacuum inspect` command lists the actions each device supports again ([afharo/node-miio#72](https://github.com/afharo/node-miio/pull/72), [#1331](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1331)).

## 1.7.6

- [Bug] Fan speed and water level: the first one the robot reports after connecting is looked up once the firmware is known. On models whose speeds depend on the firmware (e.g. the Roborock S5 with 3.5.7+), it was looked up in the wrong table: the logs said `Speed was changed to 102%, this speed is not supported`, and HomeKit didn't show the speed until it changed again ([#1326](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1326)).
- [Bug] Xiaomi Cloud map: no more `Xiaomi Cloud: failed to get the robot's map: ... objectname invalid` at the start of a cleaning (the Roborock S5 answers "locating" before its map is ready, and that was used as the map name). node-miio `0.15.1` ([afharo/node-miio#70](https://github.com/afharo/node-miio/pull/70), [#1327](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1327)).
- [Chore] node-miio `0.15.0`: it no longer depends on the unmaintained abstract-things, so installing the plugin no longer warns about the deprecated `appdirectory` and `fs-write-stream-atomic` packages ([afharo/node-miio#69](https://github.com/afharo/node-miio/pull/69), [#1325](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1325)).

## 1.7.5

- [Bug] Matter vacuum (`"serviceType": "vacuum"`): Apple Home follows the robot's state after Homebridge starts too. It only got it at startup, so a change made from the robot's app (e.g. stopping the mop washing) never showed, and Apple Home could stay on "cleaning the mop" with its controls locked. The state is also resent every 30 seconds, like in the HomeKit accessories. node-miio `0.14.0` ([#1314](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/1314), [#1323](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1323), [afharo/node-miio#66](https://github.com/afharo/node-miio/pull/66)).
- [Bug] Matter vacuum: every robot state has a Matter equivalent. node-miio now translates every status published for the MIoT vacuums (all 243, checked against their Chinese descriptions) and says what each one means. States the plugin dropped before (e.g. updating, remote control, going to a point, returning to wash the mop) are shown, and Dreame's mopping states count as cleaning. A status the plugin doesn't know shows as stopped instead of keeping the previous state, and the logs show a warning with a link to a pre-filled bug report ([#1323](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1323)).
- [Bug] Go-to-dock switch (`goToDock`): it's on whenever the robot heads back to the dock, also to wash the mop ([#1323](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1323)).
- [Chore] Docs: point non-Homebridge users to matterbridge-xiaomi-roborock, and refresh the npm keywords ([#1321](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1321), [#1322](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1322)).

## 1.7.4

- [Bug] Matter vacuum (`"serviceType": "vacuum"`): after a restart, the robot's real state replaces the one Homebridge restored from its cache. A run mode left in "Cleaning" stayed there while the robot was docked: Apple Home said it would continue cleaning later and didn't let you change the clean mode. The selected rooms are kept too: Apple Home showed them after a restart while the robot would clean everywhere. Apple Home may take a few minutes to show the new state after a restart ([#1314](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/1314), [#1319](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1319)).
- [Bug] **Mijia Robot Vacuum H40** (`xiaomi.vacuum.d101`) and other MIoT vacuums whose `serial-number` is empty: the serial number is read from `serial-no` instead of showing "unknown". node-miio `0.13.0` ([#1314](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/1314), [#1318](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1318), [afharo/node-miio#62](https://github.com/afharo/node-miio/pull/62)).

## 1.7.3

- [Bug] **Mijia Robot Vacuum H40** (`xiaomi.vacuum.d101`) and other MIoT vacuums that answer with their device ID instead of the property name: the status, battery, charging state and modes are read again (only one value was kept, so the status didn't sync and the Matter vacuum logged `Value -2 is below the nullable uint8 minimum` for the battery). node-miio `0.11.1` ([#1314](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/1314), [afharo/node-miio#59](https://github.com/afharo/node-miio/pull/59)).

## 1.7.2

- [Bug] Matter vacuum (`"serviceType": "vacuum"`): the clean mode tags follow their meaning in the Matter spec (the modes' names and numbers don't change). Quiet / Silent: LowNoise and Night. Balanced / Standard / Medium: Day, the everyday speeds (Balanced was Min, the lowest setting). The high speeds (e.g. Turbo and Max): the fastest DeepClean, the others Max (both were Max; on the S7 MaxV: Turbo and Max are Max, Max+ is DeepClean). Custom stays Vacation.
- [Chore] HomeKit water level slider (`waterBox`) of the S5 Max (`roborock.vacuum.s5e`): its ranges are now even, like the other models' (Light 1–33%, Medium 34–66%, High 67–100%, instead of 1–35%, 36–70%, 71–100%). Automations that set it to 34–35% or 67–70% now pick the next level up.
- [Chore] The fan speeds, water levels and cleaning states come from node-miio (`0.11.0`), which the plugin and matterbridge-xiaomi-roborock share, instead of the plugin's own copy (`src/models/`). No other model changes: a test pins what each one gets ([afharo/node-miio#56](https://github.com/afharo/node-miio/pull/56)).

## 1.7.1

- [Feature] Matter vacuum: warn at startup when the host has no IPv6 (Matter can't start), and when the bridge's empty Matter bridge is published (it shows up as "Not Supported" in the Home app): suggest `"externalsOnly": true` (Homebridge 2.5+). The docs recommend it for child bridges, and the new [Troubleshooting → Matter](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/blob/main/docs/troubleshooting.md#matter) section covers these, missing `@matter/*` modules and IPv6 on Docker hosts ([#1232](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/1232#issuecomment-7074496561)).
- [Chore] `package.json`: the `supports-hap` and `supports-matter` keywords, so the Homebridge UI shows the Matter badge on the plugin card (Homebridge UI 5.28+, [Matter Plugins](https://github.com/homebridge/homebridge/wiki/Matter-Plugins#declaring-supported-transports)).

## 1.7.0

- [Feature] **Roborock S7 Pro Ultra** (`roborock.vacuum.a62`): the same fan speeds and water levels as the S7, so the Matter vacuum gets the mop and vacuum & mop clean modes, and the water level is no longer logged as unsupported ([#1302](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/1302), [#1303](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1303)).
- [Chore] README: Sponsor and Ko-fi badges, a Support section, and `funding` in `package.json` ([#1300](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1300)).
- [Chore] Docs: the maintainer no longer owns any of the supported models, so changes are validated by beta testers ([#1298](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1298)).
- [Chore] CI: test the Node versions declared in `engines` explicitly (Node 22 with a load test), and group the generated release notes by label ([#1299](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1299), [#1301](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1301)).

## 1.6.0

- [Feature] **The map of the Roborock-app vacuums in the settings page**: name the rooms (with the 2x / 3x repeats), add "go to" spots and draw zones on the map of the vacuums of a Roborock app account too, not only with the Xiaomi Cloud. The rooms get the names given in the Roborock app ([#1295](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1295)).
- [Chore] Docs: the README is split into [pages](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/tree/main/docs), with a new [Fan speeds and water levels](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/blob/main/docs/speeds-and-modes.md) page: for every model, the HomeKit slider range of each fan speed and water level, and the Matter clean modes. It's generated from the plugin's code (`npm run docs:speeds`) ([#1296](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1296)).

## 1.5.0

- [Feature] **Roborock app account in the settings page**: log in with a code sent by email (no terminal needed), list the robots of the account, and add them in one click (with their `duid`, `autoroom`, and the platform's `roborock` option). The Xiaomi and Roborock sections show their app's icon ([#1292](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1292)).
- [Feature] **The room a Roborock-app robot is cleaning**: `roomSensors` and the Matter vacuum's current area follow it, as the robot reports it in its status, without the Xiaomi Cloud nor downloading the map ([#1290](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1290), [#1293](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1293)).
- [Bug] Matter vacuum: Apple Home named it after its model (e.g. `roborock.vacuum.a296`) instead of its `name`. Vacuums paired before keep their name: rename them in the Home app. The robots of a Roborock app account report "Roborock" as the manufacturer ([#1291](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1291)).
- [Chore] Update node-miio to `0.10.0`: the room being cleaned, from the robot's status ([afharo/node-miio#53](https://github.com/afharo/node-miio/pull/53), [#1293](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1293)).
- [Chore] README: a header with the Homebridge, Xiaomi Home and Roborock logos, the apps' icons in their sections, and a Trademarks section ([#1292](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1292)).

## 1.4.0

- [Feature] **Robots paired with the Roborock app** (experimental): with the platform's new `roborock` option, after a one-off `npx node-miio roborock login` (a code is sent to your email), configure a robot with its `duid` (`npx node-miio roborock devices`). No token is needed, and the IP is optional: the plugin talks to the robot in your local network when possible, and through Roborock's cloud otherwise. With `"autoroom": true`, the rooms get the names given in the Roborock app. Supported: the robots with protocol `1.0` or `L01` (most S, Q and Saros robots). Read [Roborock app](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/blob/main/docs/roborock-app.md) ([#104](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/104), [#387](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/387), [#1283](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1283)).
- [Feature] **SmartPlan** in the Matter robot vacuum (`"serviceType": "vacuum"`): on the robots that have it (e.g. Saros 20), the robot's SmartPlan replaces the "Automatic" clean mode, and it's shown as the current mode when it's picked in the Roborock app. The HomeKit fan and water box log "SmartPlan is on" instead of warning about an unsupported speed ([#1285](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1285)).
- [Bug] The water level didn't follow the robot: the plugin read it as `water_box_mode`, but node-miio's property is `waterBoxMode`. With the Matter vacuum, the current clean mode now follows the water level, and the HomeKit water level follows the changes made in the robot's app ([#1285](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1285)).
- [Bug] Matter vacuum: robots with a water slider (30 levels on the Saros 20) got one mop mode per level (37 clean modes in Apple Home). They now get Light, Medium and High Mop, and the vacuum & mop presets use the slider's low, middle and high levels ([#1286](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1286)).
- [Bug] Matter vacuum: changing the clean mode while the robot was on SmartPlan failed ("the operation couldn't be completed"): the robot refuses to change only the fan speed then (node-miio 0.9.1, [afharo/node-miio#52](https://github.com/afharo/node-miio/pull/52), [#1287](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1287)).
- [Chore] Update node-miio to `0.9.1`: Roborock app accounts (login, local and cloud connections, maps), the water level of newer firmwares, the mop-washing dock states, the robot's presets ([#1265](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1265), [#1288](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1288), [#1287](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1287)).
- [Chore] README restructured ([#1282](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1282)).

## 1.3.0

- [Feature] **The vacuum as Apple Home's native robot vacuum** (iOS 18.4+), with the new `"serviceType": "vacuum"` (platform only): start, stop and go to the dock, pause and resume, the rooms (read from the robot by default), the clean modes (one per fan speed, mop-only, and vacuum & mop presets), the battery, the dock states and the errors. It's a Matter accessory: enable Matter in the bridge that runs the plugin, and pair the vacuum with its own code. The HomeKit switches it replaces are hidden. The extras Matter doesn't cover (zones, spots, dust bin, mop dock, water tank, Do Not Disturb, the error and maintenance sensors) stay in HomeKit when enabled, and the care sensors are opt-in. Read [Robot vacuum (Matter)](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/blob/main/docs/how-it-shows-up.md#robot-vacuum-matter) ([#934](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/934), [#1275](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1275)).
- [Feature] Do Not Disturb switch (`doNotDisturb`, Roborock): no voice, dimmed lights, and the dock doesn't empty the dust bin, e.g. while someone is home. It turns the app's schedule back on, or sets `doNotDisturbStart` / `doNotDisturbEnd` ([#1136](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/1136), [#1276](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1276)).
- [Feature] Clean several zones in one run with `zoneTimeout` (like `roomTimeout`), and only the switches of the zones being cleaned are on ([#594](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/594), [#1277](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1277)).
- [Feature] Maintenance: a "needs maintenance" sensor (`maintenanceSensor`) for notifications and automations, a reset of the brushes, filter and sensors from HomeKit after replacing them (Roborock), and their remaining life is updated after each poll ([#651](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/651), [#1278](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1278)).
- [Feature] Error sensor (`errorSensor`): detected while the robot reports an error (e.g. stuck), for notifications and automations ([#232](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/232), [#1280](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1280)).
- [Feature] Fan speed and water level per zone: `speed` and `waterSpeed` in a zone set them before cleaning it, e.g. one switch to vacuum a zone and another one to mop it ([#1028](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/1028), [#1273](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1273)).
- [Feature] Mop-only cleaning on the S7 and newer (S7, S7 MaxV, S8, S7 Max Ultra, Q8 Max, Q Revo): the lowest fan speed is now "Mop" (no suction, with the mop attached) instead of "Soft" ([#791](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/791), [#1273](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1273)).
- [Bug] Every change of the robot's state and errors is reported, not only the first one: the mop drying switch, the water tank sensor, the pause switch, the water box, the dust bin lock and the errors stopped following the robot after their first cycle, until Homebridge restarted ([#1279](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1279)).
- [Chore] Build with TypeScript 7 (the compiled code is the same) ([#1213](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1213)).

## 1.2.0

- [Feature] Configure a robot by its device ID (`did`) instead of its IP and token, with the platform's `cloud` option: they're read from your Xiaomi account. When the robot stops answering, the plugin looks for it again in the account, so a new IP (or a new token, after resetting its Wi-Fi) doesn't break it anymore. Robots configured with an IP and token benefit too, when the `cloud` option is enabled. The settings page saves the `did` when adding a vacuum (or with "Save its device ID" for the ones already configured), and the form flags a vacuum with neither `did` nor `ip`.
- [Feature] Plugin settings page in the Homebridge UI ([#309](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/309)), above the usual form ([screenshot](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/blob/main/images/settings-page.png)):
  - **Log in to the Xiaomi Cloud** by scanning a QR code with the Mi Home app (no password, no terminal needed).
  - **Find your vacuums** in the account, and add them (name, IP and token) or update their token in one click.
  - **Move the vacuums still configured as accessories** (the format before 1.0, which the UI can't show) to the platform format, in one click: with all their options and their child bridge, after a backup of the config.
  - **See the map** of a Roborock vacuum, and name its rooms by clicking on them, even if the app doesn't let you name them. The names become the room cleaning switches (`rooms`). Tick 2x / 3x to also get "clean it 2 or 3 times" switches.
  - **Pick "go to" spots and draw zones on the map**: no more guessing coordinates.
- [Feature] Clean a room 2 or 3 times: `repeats: [2, 3]` in a room adds "Kitchen 2x" / "Kitchen 3x" switches ([#859](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/859)). The robot takes one count per run: the highest of the selected switches wins.
- [Feature] Several "go to" spots: `goToSpots: [{ "name", "x", "y" }]` adds a "go to …" switch per spot (the first words are configurable with `goToSpotWord`). The single `goTo` switch keeps working.
- [Feature] The room the robot is in, from its map in the Xiaomi Cloud (opt-in, Roborock only, platform mode). With the new platform option `cloud` and the vacuum's `roomSensors`, HomeKit shows an occupancy sensor per room, detected while the robot is in it. It needs a one-off `npx node-miio cloud login --qr`; your password is never stored.
- [Feature] No more token extraction: with the platform's `cloud` option, a robot configured with only its `ip` gets its token from your Xiaomi account when Homebridge starts. The token is now optional in the config.
- [Feature] The robot's position in the logs, to find the `goToX` / `goToY` coordinates: where it stops after each cleaning, and where it is when you turn on the "find me" switch ([#1020](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/1020)).
- [Chore] Update node-miio to `0.7.0`: the robots share a single list of the Xiaomi account's devices ([afharo/node-miio#41](https://github.com/afharo/node-miio/pull/41)).

## 1.1.0

- [Feature] New optional `goToDock` switch (named with `goToDockWord`, `"go to dock"` by default) that sends the robot back to the dock. It's on while the robot is on its way, and turning it off stops the robot ([#322](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/322), [#1256](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1256)).
- [Feature] New optional `mopWash` button and `mopDrying` switch to wash and dry the mop in docks that support it (S7 MaxV Ultra, S8 Pro Ultra, Q Revo…). The drying switch also shows when the dock dries the mop on its own ([#752](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/752), [#1257](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1257)).
- [Feature] New optional `waterTankEmpty` occupancy sensor, detected when the clean water tank is empty. Only for models that report it, usually the ones with a self-refilling dock ([#1169](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/1169), [#1258](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1258)).
- [Chore] Update node-miio to `0.4.0`, which adds the mop drying commands and the water tank / dock status ([#1259](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1259)).

## 1.0.1

- [Bug] An `accessories` block edited in the Homebridge UI (which saves the new `devices: [...]` platform format into it) works again: the accessory uses its first device, and the log explains how to move the block to `platforms` ([#1248](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/1248)).
- [Bug] Room cleaning: send numeric room IDs as numbers. Some models (e.g. the S5) failed to start the room cleaning when they received them as strings ([#1032](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/1032)).

## 1.0.0

> [!WARNING]
> **Potentially breaking changes.** This version is built around registering the plugin as a **platform** instead of an accessory.
> The legacy accessory mode **still works**, but it's no longer the recommended (or the UI-supported) way to configure the plugin. Please read the notes below before upgrading.

### ⚠️ Breaking changes

- **The Homebridge UI now configures the plugin as a platform** (`config.schema.json`). Your existing `accessories` config keeps working as it is, but the UI can no longer edit it. You'll need to edit it in the JSON config, or move it to the `platforms` section.
- **Moving a vacuum from `accessories` to `platforms` creates a new accessory in HomeKit.** You'll need to assign it to its room again, and re-create the scenes and automations that used it. In platform mode, the accessory is identified by its `name`, so **renaming it creates a new accessory too**.
- In platform mode, the accessory is only published once the plugin has connected to the robot. After the first run, it's cached.
- In platform mode, the exposed services may change after an upgrade, because they now depend on what the robot supports:
  - `waterBox` is enabled automatically on the models that support it, unless you set it explicitly. Set `"waterBox": false` to keep it disabled.
  - Switches that are no longer exposed (e.g. removed rooms) are removed from the accessory.

### Migrating from accessory to platform

1. Move each entry from `accessories` to a `devices` array inside a new `platforms` entry, and replace `"accessory": "XiaomiRoborockVacuum"` with a single `"platform": "XiaomiRoborockVacuum"` (see the README for a full example):
   ```jsonc
   "platforms": [
     {
       "platform": "XiaomiRoborockVacuum",
       "devices": [{ "name": "Vacuum", "ip": "192.168.1.150", "token": "…" }]
     }
   ]
   ```
2. Optional: if you copied the `rooms` config from the logs (semi-automatic rooms), you can replace it with `autoroom` again. The rooms are now resolved and saved automatically. Don't set both `rooms` and `autoroom`.
3. Restart Homebridge, then add the new accessory to its room and to your scenes and automations in the Home app.

### Enhancements

- Register as a platform, to add services dynamically after connecting to the robot ([#855](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/855), [#1037](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1037)).
- Rooms (`autoroom`) are resolved before registering the services in platform mode, so their switches show up without restarting. The resolved rooms are saved automatically and used as a fallback if they can't be retrieved (e.g. the timer was deleted) ([#1238](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1238)).
- In platform mode, `waterBox` is enabled automatically on the models that support it (using the water levels reported by [node-miio](https://github.com/afharo/node-miio)), unless set explicitly.
- In accessory mode, the logs suggest moving to the platform format.

## 0.37.0

> [!IMPORTANT]
> **Looking for a new maintainer**: I no longer own a supported device, so I can't test changes against real hardware. Fixes are now validated by automated tests and your feedback. Interested in taking over? Comment on [#1232](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/1232).

- [Breaking] Requires Node.js 22.12+, 24 or 26 (Node.js 20 is EOL).
- [Feature] The plugin now uses [node-miio](https://github.com/afharo/node-miio) (`0.3.0-beta.4`) instead of its bundled copy of `miio` ([#1235](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1235)):
  - Support for **any MIoT vacuum** (Xiaomi, Dreame, Mijia, ijai, newer Viomi like the S9 and V13…), driven by its spec from [miot-spec.org](https://home.miot-spec.com). Specs are cached on disk, and a snapshot of every vacuum spec is bundled for offline setups. Previously, these models received Roborock commands and timed out (e.g. [#443](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/443), [#328](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/328)).
  - Models that are not listed in `models.ts` now use the fan speeds and water levels reported by node-miio (e.g. from their MIoT spec), instead of the Roborock defaults.
  - New CLI command: `miio-vacuum spec <model>` shows the spec node-miio resolves for a model. Please include its output when reporting issues about a new model.
- [Bug] The dock sensor now reports the robot as docked when its battery is fully charged.
- [Chore] Fewer runtime dependencies: only `node-miio`, `rxjs` and `semver`.
- [Chore] Dependency updates.

## 0.36.0

- [Bug] Restore periodic vacuum state polling and connection recovery.
- [Bug] Fix incompatibility issue with Homebridge v2.3.0 ([#1217](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/1217))

## 0.35.0

- [New Model] Add support for Roborock Q5 Pro. Thank you @kirylvolkau ([#1178](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1178))

## 0.34.1

- [Chore] Releasing a new version to show the callout to the [new Matterbridge alternative](https://github.com/afharo/matterbridge-xiaomi-roborock).

## 0.34.0

- [New Model] Add waterbox support for Roborock S7 Max Ultra. ([#1027](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1027))

## 0.33.0

- [New Model] Add waterbox support for Roborock Q8 Max+. Thank you, @jmago17 ([#1026](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/1026))

## 0.32.1

- [Chore] Prepare for Homebridge v2 ([#958](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/958)) - Explicitly claim the compatiblity.

## 0.32.0

- [Chore] Prepare for Homebridge v2 ([#958](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/958))
  - It ensures compatibility with the upcoming v2 version of Homebridge.
- [Chore] Exclude test and mock files from the final NPM package ([#856](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/856))

## 0.31.1

- [Bug] Fix iOS16 naming issues but preserving user overrides ([#845](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/845))

## 0.31.0

- [Bug] Fixed: push room names from settings to homekit ([#829](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/829)) (thank you, @YoeriVD)

## 0.30.0

- [New Model] Add support for Roborock Q Revo ([#790](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/790))

## 0.29.1

- [Bug] Allow turning off the Waterbox ([#788](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/788))

## 0.29.0

- [New Model] Added support for Roborock S8. Thank you @Gundika ([#696](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/696))

## 0.28.1

- [Bug] Room Service: Wait for connection before applying the auto-room discovery ([#618](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/618))

## 0.28.0

- [New Model] Improved support to Viomi models based on the implementation from `python-miio` ([#580](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/580))
- [tech debt] Improved code coverage ([#171](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/171))

## 0.27.0

- [Bug] Remove peer dependency on `hap-nodejs` as some folks had issues ([#558](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/558))
- [Bug] Accessories are randomly presented so the main service loses the primary status ([#542](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/542))
- [Bug] Reset cleaning status of Rooms and Zones after cleaning is completed ([#546](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/546))

## 0.26.5

- [Bug] `goTo` now shows on "waiting". Disabling sends it back to the dock. Thank you @luc-ass ([#544](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/544))

## 0.26.4

- [Bug] `dustBin` config not showing on the Config UI. Thank you @luc-ass ([#535](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/535))

## 0.26.3

- [Bug] Fix warning _The plugin "\*" defines 'homebridge' and/or 'hap-nodejs' in their 'dependencies'..._ ([#533](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/533))

## 0.26.2

- [Bug] Fix warning _SET handler returned write response value_ ([#529](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/529))

## 0.26.1

- [Bug] Add dependency to `hap-nodejs` ([#531](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/531)).

## 0.26.0

- [Enhancement] Add Dust Bin needs to be emptied indicator ([#111](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/111)).

## 0.25.1

- [Bug] Handle negative responses for the Maintenance indicators of Sensors & Brushes ([#366](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/366))

## 0.25.0

- [Enhancement] Add `serviceType: "switch"` config to expose the main service as a switch (only ON/OFF capabilities) instead of a fan (ON/OFF + speed control). ([#458](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/458))
- [tech debt] Main file broken down into sub-services for better code maintainability and testability. ([#517](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/517))
- [tech debt] Improved test code coverage. (WIP #171)

## 0.24.1

- [Bug] Broken import after moving to TS fixed ([#519](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/519))

## 0.24.0

- [Enhancement] Add support for Max+ speed mode (S7 MaxV). Thank you @nicolasbigot! ([#515](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/515))
- [tech debt] Initial migration to Typescript ([#514](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/514))

## 0.23.0

- [Enhancement] Add Go To Button. Thank you @luc-ass! ([#511](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/511))

## 0.22.0

- [Enhancement] Add support for S7 MaxV. Thank you @khad! ([#508](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/508))
- [Bug] Fixed typo `Hight` to `High`. Thank you @khad! ([#507](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/507))

## 0.21.0

- [Enhancement] Add toggle to disable Care Services. Thank you @jasper-seinhorst! ([#501](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/501))

## 0.20.1

- [Bug] Viomi fails to retrieve the SerialNumber ([#456](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/456))

## 0.20.0

- [Enhancement] Roborock S7 Auto-Empty-Dock Support. Thank you @Skjall! ([#438](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/438))

## 0.19.0

- [New model] Added support for `roborock.vacuum.a15`. Thank you @Baggns! ([#423](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/423))

## 0.18.1

- [Bug] Private methods starting with `#` do not work in Node.js v12 ([#382](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/382))

## 0.18.0

- [Enhancement] Reduce NPM bundle size ([#376](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/376))
- [Enhancement] Revisit `miio` connection layer ([#334](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/334))  
  This is an attempt to fix the reconnection issues ([#367](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/367), [#299](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/299), [#227](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/227)).

## 0.17.1

- [Bug] Percentages could be over 100% when maintenance is long overdue, returning `Filter Life Level` below 0 ([#366](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/366)).

## 0.17.0

- **[Breaking change]** Delete the `delay` option. The reasoning: it slows down the start and `homebridge@1.3.0` marks this plugin as slow ([#361](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/361)). Also, it doesn't work as expected in all the OSs.
- [Bug] Ensure SerialNumber is returned as string ([#373](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/373))

## 0.16.2

- [Bug] Fix `pause` option not returning a state in some cases ([#359](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/359)).

## 0.16.1

- [Bug] Fix `rockrobo.vacuum.v1` speeds ([#311](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/311)) (reverting the changes in #296 because it's breaking some everyone else).

## 0.16.0

- [Enhancement] Add the config option `roomTimeout` so the plugin auto-starts the cleaning after the specified number of seconds when a Room switch has been enabled/disabled ([#326](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/326))

Thank you to @normen for this release!

## 0.15.2

- [Bug] Refer to the services' attached `.roomId` property ([#327](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/327))

## 0.15.1

- [Bug] Fix `autoroom` bug after rooms Services renamed ([#324](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/324))

## 0.15.0

- **[Breaking change]** You can now enable multiple rooms at once! This is a breaking change for users that already used the old behaviour (one room at a time). Read more in the PR that introduced the changes ([#317](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/317))
- [Models] Model `roborock.vacuum.a9` is renamed to `roborock.vacuum.a09` ([#314](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/314))
- [Bug] Fix bug introduced in 0.14.1 that printed `undefined` at the end of the logs ([#316](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/316))

Thank you to @ileodo por this release!

## 0.14.1

- [Bug] Fix bug in 0.14.0

## 0.14.0 - Broken

- [Enhancement] Add `silent` log config to stop logging `info` and `debug` messages ([#307](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/307))

## 0.13.6

- [Bug] Fix speed mappings for rockrobo.vacuum.v1 ([#296](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/296))

## 0.13.5

- [Bug] WaterMode doesn't register OFF requests ([#284](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/284))

## 0.13.4

- [Enhancement] Validate if autoroom and rooms are used at the same time ([#270](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/270))

## 0.13.3

- [Models] Add `roborock.vacuum.a9`

## 0.13.2

- [Models] Add Roborock T7 ([#265](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/265))

## 0.13.1

- [Enhancement] Add support for token in the params of the CLI `miio-vacuum` ([#262](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/262))

## 0.13.0

- [Enhancement] Add "find me" switch to locate Roborock
- [Enhancement] Add configuration for "find me" word
- [Enhancement] Add configuration for "pause" word
- [Bug] Waterbox speed is reported, even if no cleaning is active

Thank you @L-C-P for all these additions.

## 0.12.2

- [Bug] Callbackify is missing ([#254](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/254))

## 0.12.1

- [Bug] Avoid services requests while the device is not connected yet ([#251](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/251))

## 0.12.0

- [Models] Add Roborock S6 MaxV to list of models
- [Bug] Roborock S6 MaxV | Model report 106% FanSpeed ([#235](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/235))
- [Bug] Roborock S6 MaxV | Model stop cleaning is throwing an error ([#236](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/236))
- [Bug] Xiaomi App modesetting update is wrong, if only fan speed or water speed is changed from custom to fixed value or vice versa ([#238](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/238))
- [Bug] Install binary as `miio-vacuum` to avoid clashing with the deprecated `miio` library ([#222](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/222))

## 0.11.9

- [Bug] `config.schema.json`: remove "\*" because it shows duplicated entries

## 0.11.8

- [Bug] Fix zones layout in `config.schema.json` ([#218](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/218))

## 0.11.7

- [Bug] Fix zones definition in `config.schema.json` ([#218](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/218))

## 0.11.6

- [Bug] Viomi: Add consumable status (main/side brush lives) ([#216](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/216))

## 0.11.5

- [Bug] Viomi: Fix charging state and battery level ([#216](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/216))

## 0.11.4

- [Bug] Only show errors the first time they happen ([#162](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/162))

## 0.11.3

- [Bug] Some `roborock.vacuum.m1s` require Viomi command to clean rooms and some others Roborock's way :scream: (#141 & #215)

## 0.11.2

- [Bug] Remove `homebridge` from `peerDependencies` as it fails some installations

## 0.11.1

- [Bug] Viomi models class can't be created as an extension of Roborock

## 0.11.0

- [Models] S5 should use the gen4 speeds ([#131](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/131))
- [Models] Add support for Viomi models (#100 #199 #150)
- [Models] Some Mijia models use a mix of a set of commands of Viomi and Roborock :scream: ([#141](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/141))
- [Bug] Set `error_code` to `0` after logging it to clear it up ([#193](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/193))

## 0.10.1

- [Enhancement] Updated internal dependencies and removed vulnerability warnings

## 0.10.0

- [Enhancement] Move `nicoh88-miio` library to this module ([#196](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/196))
- [Feature] Provide aggregated `FilterLifeLevel` characteristic in the fan service ([#145](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/145))

## 0.9.0

- [Bug] Xiaowa E202-02 fails to go back to the dock ([#181](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/181)) - Thanks @bedrin
- [Bug] Xiaowa E202-02 successful response is upper-cased "OK" - Thanks @bedrin
- [Bug] Pause before going to dock ([#180](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/180)) - Thanks @bedrin
- [Bug] Fixes connection drops and outdated statuses ([#146](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/146)) - Thanks @bedrin

## 0.8.4

- [Models] `rockrobo.vacuum.v1` now supports new speed modes - Thank you @mrreview

## 0.8.3

- [Bug] Fix the `minStep` maths ([#190](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/190)) - Thank you @bedrin

## 0.8.2

- [Models] Fix Xiaowa E202-02 modes ([#179](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/179)) - Thank you @bedrin
- [Bug] Fix Xiaowa E202-02 fail to go to the dock ([#180](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/180))
- [Bug] Fix stalled updates ([#146](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/146))

## 0.8.1

- [Bug] Avoid calling `homebridge@1.x.x` new methods if they are not available ([#185](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/185))

## 0.8.0

- **[Breaking Change]** The fan speeds are now evenly distributed. So the speeds follow a step-based pattern:
  - If 5 possible states => 0%, 25%, 50%, 75% and 100%
  - If 6 possible states => 0%, 20%, 40%, 60%, 80% and 100%
  - If 7 possible states => 0%, 16%, 32%, 48%, 64%, 80% and 96%
- [Models] Add Roborock S6 Pure to list of models ([#176](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/176))
- [Feature] Report native `FilterMaintenance` services for the care indicators
- [Bug] Fix error duplication in logs ([#162](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/162))

## 0.7.7

- [Models] Add "Mop" mode for model S6 ([#144](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/144))
- [Models] Add "Custom" mode for model S5-Max ([#110](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/110))
- [Fix] Move `system-sleep` to optional dependencies to fix installation errors that fail to compile it ([#151](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/151))

## 0.7.6

- [Feature] Semiautomatic determination of room ids ([read the README for usage](./README.md#semi-automatic))
- [Fix] Log errors when not an error from the protocol

## 0.7.5

- Bugfix: Move "miio" lib git-package to npm-package "miio-nicoh88"

## 0.7.3

- Feature: Add support for Roborock T4 with gen3 speeds
- Feature: AutoRoom Generation (only S6)
- Feature: Add support for Mi Vacuum Robot 1S
- Feature: Startdelay for testing

## 0.7.2

- Bugfix: Stop cleaning, go to dock

## 0.7.1

- Bugfix: config.schema.json update for homebridge-config-ui-x
- Bugfix: config cleanword default "cleaning" if not sets in config.json
- Bugfix: Add subtype to the pause switch

## 0.7.0

- Feature: Room cleaning with separately switch for each room

## 0.6.8

- Bugfix: Going to dock on speed 0, not stop

## 0.6.7

- Bugfix: Readme fix

## 0.6.6

- Feature: Support the new WaterBox property (S5 Max)
- Improve: Reduce changed logs by only logging when the value is actually new
- Improve: Vacuum error handling
- Improve: Fanspeed / Fanmode handling
- Improve: miio library accept all "WORD.vacuum.\*"
- Bugfix: Fix the unhandled promises

## 0.6.5

- Feature: Add support for Roborock S5 Max
- Improve: Refresh the state every 30s to ensure miio is still properly connected
- Bugfix: Battery level
- Bugfix: UnhandledPromiseRejectionWarning on startup when it fails to connect

## 0.6.4

- Feature: Add support for Roborock Xiaowa E20

## 0.6.3

- Improve: roborock.vacuum.t6 fanSpeed not supported issue [PR](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/70)

## 0.6.2

- Feature: Add support for Mi Robot 1S
- Improve: Controlled Connection Retries [PR](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/pull/66)

## 0.6.1

- Feature: Add support for Roborock T6

## 0.6.0

- Improve: Support for Roborock S6
- Improve: More generic logic on the different model's speed modes definition

## 0.5.1

- Feature: Add support for Roborock S6

## 0.5.0

- Refactoring by @afharo
  - re-connection mechanism
  - javascript promises (async/await)

## 0.4.2

- Feature: Add support for homebridge-config-ui-x - thx @pisikaki

## 0.4.1

- Update engine versions from homebridge and node

## 0.4.0

- Feature: Mopping is now supported. [#31](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/31)
- Feature: Slightly different Speedmodes between Gen1 and Gen2 considered.
- Bugfix: Initializing status values to variables at startup, there were problems when the robot was not docked when starting homebridge. [#15](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/15) & [#30](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/30)
- Bugfix: `pause` functionality improved. [#15](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/15) & [#30](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/30)
- Bugfix: Logging improved.

## 0.3.2

- Bugfix: "Unknown error" with meaningful error message.

## 0.3.1

- README customized (`root` with `sudo su -`).

## 0.3.0

- Feature: Additional characteristics (4) for care indicator of sensors, side brush, main brush and filter added (Eve App).

## 0.2.2

- Bugfix: Own Fork from "miio" with fixed for [#5](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/5), [#6](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/6) and [#7](https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/issues/7).

## 0.2.1

- Bugfix: Fanspeed levels over HomeKit improved.

## 0.2.0

- Rewrite plugin, changed logic.
- Bugfix: Connection establishment improved.
- Bugfix: `UnhandledPromiseRejectionWarning`

## 0.1.5

- Feature: ERRORs from miio-API added.

## 0.1.4

- Bugfix: If `pause` / `dock` in `config.json` enabled.
- Bugfix: `cannot read property getCharacteristic of undefined`.

## 0.1.3

- Feature: Logging added.
- Bugfix: `UnhandledPromiseRejectionWarning`.
- README customized.

## 0.1.2

- Feature: Deviceinfos (model, serial and firmware version) shows at startup.
- Bugfix: `UnhandledPromiseRejectionWarning`.
- README customized.

## 0.1.1

- README typo.

## 0.1.0

- First version.
