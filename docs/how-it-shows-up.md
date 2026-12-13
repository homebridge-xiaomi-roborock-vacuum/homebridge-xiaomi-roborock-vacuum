# How the vacuum shows up

[← Back to the README](../README.md)

`serviceType` picks it:

- `"vacuum"`: Apple Home's native [robot vacuum (Matter)](#robot-vacuum-matter). Recommended with iOS 18.4 or later.
- `"fan"` (default): a [fan](#fan). On starts the cleaning, off sends the robot to the dock, and the speed is the fan
  speed.
- `"switch"`: a [switch](#switch), on/off only.

<img src="https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/blob/main/images/screenshot1.jpg?raw=true" alt="The vacuum as a fan in the Home app" width="220">
<img src="https://github.com/homebridge-xiaomi-roborock-vacuum/homebridge-xiaomi-roborock-vacuum/blob/main/images/screenshot2.jpg?raw=true" alt="The vacuum in the Eve app" width="220">

## Robot vacuum (Matter)

Apple Home only shows its robot vacuum tile for Matter devices. With `"serviceType": "vacuum"`, the plugin exposes the
vacuum through Homebridge's Matter support:

- Start, stop, pause, resume and go to the dock.
- The rooms: pick the ones to clean in the Home app. They're read from the robot, or taken from `rooms` / `autoroom`
  when set. With the [Xiaomi Cloud](xiaomi-cloud.md) or the [Roborock app](roborock-app.md), the Home app shows
  the room the robot is in. The selection goes back to the whole home once the cleaning ends, or when a cleaning starts
  from the robot's app (the robot doesn't tell which rooms the app sent).
- The clean modes: one per fan speed, mop-only (on the models with a "Mop" fan speed), and vacuum & mop presets
  (Automatic, Deep clean, Quiet) on the models with a water box. What each one sets on your model: [Fan speeds and water
  levels](speeds-and-modes.md).
- The battery, the dock states (charging, emptying the dust bin, washing the mop…) and the errors.

To set it up:

1. Enable Matter in the bridge that runs the plugin: a `matter` block in its `_bridge` (a child bridge, recommended)
   or in `bridge`. In the Homebridge UI, it's in the bridge settings (Homebridge's
   [Enabling Matter](https://github.com/homebridge-plugins/homebridge-matter/wiki/Enabling-Matter) guide shows where). On a child bridge, also set `"externalsOnly": true`
   (**Externals Only** in the UI, Homebridge 2.5 or later): the vacuums are paired on their own (see below), so the
   child bridge's own Matter bridge stays empty, and the Home app would list it as a "Not Supported" accessory. If you
   only want the robot vacuum (none of the plugin's HomeKit switches and sensors), also turn off HAP on the child
   bridge (`"hap": { "enabled": false }`, **Enable HAP** off in the UI): otherwise its HomeKit bridge keeps showing up
   in the Home app's nearby accessories, waiting to be paired. Matter needs IPv6 on the host: see
   [Troubleshooting](troubleshooting.md#matter).

   ```json
   {
     "platform": "XiaomiRoborockVacuum",
     "devices": [
       {
         "name": "Vacuum",
         "ip": "192.168.1.150",
         "token": "…",
         "serviceType": "vacuum"
       }
     ],
     "_bridge": {
       "username": "0E:12:34:56:78:9A",
       "port": 51830,
       "matter": { "externalsOnly": true }
     }
   }
   ```

2. Restart Homebridge, and add the vacuum in the Home app with **its own pairing code**, shown in the Homebridge UI and
   in the logs (`Commissioning codes for …`). Apple Home pairs robot vacuums separately from the bridge.
   It gets the vacuum's `name`. Vacuums paired before 1.5.0 were named after their model (e.g. `roborock.vacuum.a15`):
   rename them in the Home app.

The Matter vacuum replaces the fan and these options: `pause`, `findMe`, `goToDock`, `dock`, `waterBox`,
`roomSensors` and the room switches. The options Matter doesn't cover stay in HomeKit, as a separate accessory, when
enabled: zones, go to, spots, dust bin and collection, mop wash and drying, water tank, Do Not Disturb, the error and
maintenance sensors, and the care services (only with `"disableCareServices": false`).

Without Matter, the plugin logs a warning and shows a fan. Switching back to `"fan"` or `"switch"` removes the Matter
vacuum: remove it from the Home app too.

## Fan

`"fan"` (the default) shows the vacuum as a fan:

- **On** starts the cleaning: the rooms whose switches are on (see [Rooms](rooms-and-zones.md#rooms)), or the whole
  home when none is.
- **Off**, while the robot cleans or is paused, stops it and sends it to the dock.
- **The speed slider** is the fan speed: each range of the slider is one of the robot's fan speeds, and the plugin moves
  the slider to the top of the range it picks. 0% stops the cleaning, like Off. The ranges of each model are in
  [Fan speeds and water levels](speeds-and-modes.md).
- With `waterBox`, a second fan sets the water level, the same way.

The other options (switches, sensors…) show up next to it, in the same accessory.

## Switch

`"switch"` shows the vacuum as a switch: **on** and **off** work like the fan's, without the speed slider. The fan
speed stays the one set in the robot's app. The other options show up next to it, as with the fan.
