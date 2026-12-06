# Zoran's Modern FPS

*Zoran's Shooter: Modern Edition — created from Val's ideas (VA3FOD), built with Gemini and Grok Bot*

A WebGL 3D first-person shooter for **phone** and **desktop**. Five sectors of keycard-and-combat action, sculpted PBR enemies, dynamic lighting, quality settings, and phone motion controls with haptic feedback. A computer uses the keyboard and mouse.

**▶ Play:** https://va3fod.github.io/brimstone-outpost/

Use that https link (not a file opened from disk) for phone motion and vibration. Browsers usually allow those only on a secure site after you tap Deploy. The game loads Three.js from a CDN, so a network connection is needed.

The previous path [zoran_shooter_modern.html](https://va3fod.github.io/brimstone-outpost/zoran_shooter_modern.html) still works; it is a small redirect to the same game. `index.html` is the only copy of the game.

This V3.1 release is the current game on this site. It replaces the earlier Grok-built V1.1 game. Older versions remain in git history and in the [v2.6](https://github.com/va3fod/brimstone-outpost/releases/tag/v2.6), [v2.5](https://github.com/va3fod/brimstone-outpost/releases/tag/v2.5), [v2.4](https://github.com/va3fod/brimstone-outpost/releases/tag/v2.4), [v2.3](https://github.com/va3fod/brimstone-outpost/releases/tag/v2.3), [v2.2](https://github.com/va3fod/brimstone-outpost/releases/tag/v2.2), [v2.1](https://github.com/va3fod/brimstone-outpost/releases/tag/v2.1), [v1.1](https://github.com/va3fod/brimstone-outpost/releases/tag/v1.1), and [v1.0](https://github.com/va3fod/brimstone-outpost/releases/tag/v1.0) releases. V3.0 is the revision on main just before this one.

## What's inside
- Five sectors: **Outpost Gate, Coolant Works, The Foundry, Ashen Halls, Brimstone Core** (The Warlord).
- Weapons: Pulse Blade, Pulse Sidearm, Scattergun, Rotary Cannon, Rocket Launcher.
- Red, blue and yellow keycards; medkits, armor, ammo crates, and explosive canisters.
- Graphics quality: Ultra (full lighting + fog), High (balanced 60 FPS), or Performance.
- Phone motion: a quick push of the phone away from you, then a stop, sends you forward. A pull toward you, then a stop, sends you straight backward. Speed coasts and friction stops you; a harder jolt is faster, and another jolt adds speed. A full-speed push takes about **2.5 s** to coast to a stop (max speed **1.75×** walk). The stop at the end of a push is not a backward command. Turning is your real body rotation about the vertical (default **3×**, tunable). Tilting the top of the phone **toward you aims up**, and away from you aims down, from the grip captured at the start or when you tap **CAL**. Invert aim flips that. The floor stays level with the real floor in any roll, including past sideways. The speed readout starts as a small **MOTION** button at the bottom of the screen. Tap it for **STOP**, **CAL**, **CTR**, and **DBG**, and tap **HIDE** to close it. That choice is remembered. Deploy asks you to hold the phone still for about a second so a gyro bias can be learned. If the view keeps turning while the phone is still, or the bias is out of range, it recalibrates. If that fails, the game pauses on **Hold still to recalibrate** until the phone is steady. **CTR**, or a double-tap on **MOTION**, recenters heading. **DBG** shows the bias and the drift state, and can copy the last 10 seconds of sensor data. Optional on-screen **FWD** / **BACK** buttons live in Graphics & Motion and are off unless you turn them on. Turning and aiming stay on the sensors. A phone that reports the gyro in radians, with the axes swapped, or with the opposite sign is corrected from a real tilt. A Chrome phone on degrees keeps the same feel as V3.0.
- Phone play is motion only. The motion settings are jolt sensitivity, max speed, glide time, turn gain, aim gain, and invert aim. Graphics & Motion is remembered in the browser. A saved choice of the old virtual stick is ignored.
- In-game **How to Play & Motion** guide (HELP).
- **Stats**, saved on this device: per-sector best time, kills, accuracy, and which difficulties you have cleared, plus all-time clears, kills, shots, accuracy, play time, and deaths. Reset is behind a confirm step. **About** has the version and an optional Interac e-Transfer tip line. Neither is on screen during a fight.

## How to play
Collect the keycards that open matching blast doors, fight through each sector, and use the spinning blue extraction portal to advance. In Sector 5 the portal stays sealed until The Warlord is defeated.

On a phone, tap **DEPLOY** and allow motion sensors if the browser asks. If motion access is denied, the game explains how to allow it and lets you retry. On a computer, the same **DEPLOY** uses the keyboard and mouse.

## Controls
| | Desktop | Phone |
|---|---|---|
| Move | W A S D (Shift = sprint). Hold right click to move forward | Push away and stop to go forward (you coast, then slow down). Pull toward you and stop to go backward. A harder push is faster. Optional FWD / BACK buttons are off unless enabled in Graphics & Motion |
| Look / Aim | Mouse (click the 3D view to lock the cursor). Moving the mouse down looks down. Arrow keys also turn | Turn your body left or right. Tilt the top of the phone toward you to aim up, and away to aim down. CAL re-centers that grip. CTR recenters heading. Invert aim flips the phone tilt only |
| Fire | Left click. Hold it to keep firing on automatic weapons | FIRE |
| Open doors / exit | Space (E and F still work) | USE |
| Switch weapon | 1–5 or mouse wheel (one notch at a time) | WPN |
| Minimap | M | MAP |
| Pause | P or Esc | Pause |
| Halt motion | — | STOP, inside the MOTION panel |
| Re-center aim | — | CAL, inside the MOTION panel |
| Recenter heading | — | CTR, or double-tap the MOTION button |
| Sensor numbers | — | DBG, inside the MOTION panel. The numbers, the bias, and the drift state sit in a corner. Copy sensor log copies about 10 seconds |
| Help | — | HELP |

The repository keeps its original name (`brimstone-outpost`) so the play link stays the same.

Made by Val, VA3FOD

Phone-motion math is in [`motion-controls.js`](motion-controls.js). Desktop mouse, wheel, and key mapping is in [`desktop-input.js`](desktop-input.js). Career stats are in [`stats-store.js`](stats-store.js). `node --test test/motion-controls.test.js test/sensor-trace.test.js test/desktop-input.test.js test/stats-store.test.js` replays the sensor traces, the desktop mapping, and the stats store (a recorded level, bests, totals, reset, and a corrupt save).
