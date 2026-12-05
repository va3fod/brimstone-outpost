# Zoran's Modern FPS

*Zoran's Shooter: Modern Edition — created from Val's ideas (VA3FOD), built with Gemini and Grok Bot*

A WebGL 3D first-person shooter for **phone** and **desktop**. Five sectors of keycard-and-combat action, sculpted PBR enemies, dynamic lighting, quality settings, and optional phone motion (IMU) controls with haptic feedback.

**▶ Play:** https://va3fod.github.io/brimstone-outpost/

Use that https link (not a file opened from disk) if you want phone motion controls and vibration. Browsers usually allow those only on a secure site after you tap Deploy with Phone Motion. The game loads Three.js from a CDN, so a network connection is needed.

The previous path [zoran_shooter_modern.html](https://va3fod.github.io/brimstone-outpost/zoran_shooter_modern.html) still works; it is a small redirect to the same game. `index.html` is the only copy of the game.

This V2.9 release is the current game on this site. It replaces the earlier Grok-built V1.1 game. Older versions remain in git history and in the [v2.6](https://github.com/va3fod/brimstone-outpost/releases/tag/v2.6), [v2.5](https://github.com/va3fod/brimstone-outpost/releases/tag/v2.5), [v2.4](https://github.com/va3fod/brimstone-outpost/releases/tag/v2.4), [v2.3](https://github.com/va3fod/brimstone-outpost/releases/tag/v2.3), [v2.2](https://github.com/va3fod/brimstone-outpost/releases/tag/v2.2), [v2.1](https://github.com/va3fod/brimstone-outpost/releases/tag/v2.1), [v1.1](https://github.com/va3fod/brimstone-outpost/releases/tag/v1.1), and [v1.0](https://github.com/va3fod/brimstone-outpost/releases/tag/v1.0) releases. V2.8 is the revision on main just before this one.

## What's inside
- Five sectors: **Outpost Gate, Coolant Works, The Foundry, Ashen Halls, Brimstone Core** (The Warlord).
- Weapons: Pulse Blade, Pulse Sidearm, Scattergun, Rotary Cannon, Rocket Launcher.
- Red, blue and yellow keycards; medkits, armor, ammo crates, and explosive canisters.
- Graphics quality: Ultra (full lighting + fog), High (balanced 60 FPS), or Performance.
- Phone motion (V2.8): a quick push of the phone away from you, then a stop, sends you forward. A pull toward you, then a stop, sends you straight backward. Speed coasts and friction stops you; a harder jolt is faster, and another jolt adds speed. The same shove goes about 40% faster than V2.7, and a full-speed push takes about **2.5 s** to coast to a stop (max speed **1.75×** walk). The stop at the end of a push is not a backward command. Turning is your real body rotation about the vertical (default **3×**, tunable). Tilting the top of the phone **toward you aims up**, and away from you aims down, from the grip captured at the start or when you tap **CAL**. Invert aim flips that. The floor stays level with the real floor in any roll, including past sideways. **STOP** kills speed. **DBG** shows live sensor numbers. Gyro bias keeps learning while the phone is still, so the view does not drift.
- Virtual stick + drag look is still the fallback under Graphics & Motion. The motion settings are jolt sensitivity, max speed, glide time, turn gain, aim gain, and invert aim. Graphics & Motion is remembered in the browser.
- In-game **How to Play & Motion** guide (HELP).
- **Stats**, saved on this device: per-sector best time, kills, accuracy, and which difficulties you have cleared, plus all-time clears, kills, shots, accuracy, play time, and deaths. Reset is behind a confirm step. **About** has the version and an optional Interac e-Transfer tip line. Neither is on screen during a fight.

## How to play
Collect the keycards that open matching blast doors, fight through each sector, and use the spinning blue extraction portal to advance. In Sector 5 the portal stays sealed until The Warlord is defeated.

On a phone, tap **Deploy with Phone Motion (IMU)** on the title screen and allow motion sensors if prompted. You can switch to virtual stick + drag look anytime under Graphics & Motion.

## Controls
| | Desktop | Phone (touch) | Phone (IMU motion) |
|---|---|---|---|
| Move | W A S D (Shift = sprint) | Left thumb joystick | Push away and stop to go forward (you coast, then slow down). Pull toward you and stop to go backward. A harder push is faster |
| Look / Aim | Mouse (click the 3D view to lock the cursor) or arrow keys | Drag on the right side | Turn your body left or right. Tilt the top of the phone toward you to aim up, and away to aim down. CAL re-centers that grip. Invert aim flips it |
| Fire | Click or Space | FIRE | FIRE |
| Open doors / exit | E or F | USE | USE |
| Switch weapon | 1–5 or mouse wheel | WPN | WPN |
| Minimap | M | MAP | MAP |
| Pause | P or Esc | Pause | Pause |
| Halt motion | — | — | STOP |
| Re-center aim | — | — | CAL |
| Sensor numbers | — | — | DBG |
| Help | — | HELP | HELP |

The repository keeps its original name (`brimstone-outpost`) so the play link stays the same.

Made by Val, VA3FOD

Phone-motion math is in [`motion-controls.js`](motion-controls.js). Career stats are in [`stats-store.js`](stats-store.js). `node --test test/motion-controls.test.js test/stats-store.test.js` replays the sensor traces and the stats store (a recorded level, bests, totals, reset, and a corrupt save).
