# Zoran's Modern FPS

*Zoran's Shooter: Modern Edition — made with Gemini*

A WebGL 3D first-person shooter for **phone** and **desktop**. Five sectors of keycard-and-combat action, sculpted PBR enemies, dynamic lighting, quality settings, and optional phone motion (IMU) controls with haptic feedback.

**▶ Play:** https://va3fod.github.io/brimstone-outpost/

Use that https link (not a file opened from disk) if you want phone motion controls and vibration. Browsers usually allow those only on a secure site after you tap Deploy with Phone Motion. The game loads Three.js from a CDN, so a network connection is needed.

The previous path [zoran_shooter_modern.html](https://va3fod.github.io/brimstone-outpost/zoran_shooter_modern.html) still works; it is a small redirect to the same game. `index.html` is the only copy of the game.

This V2.6 release is the current game on this site. It replaces the earlier Grok-built V1.1 game. Older versions remain in git history and in the [v2.5](https://github.com/va3fod/brimstone-outpost/releases/tag/v2.5), [v2.4](https://github.com/va3fod/brimstone-outpost/releases/tag/v2.4), [v2.3](https://github.com/va3fod/brimstone-outpost/releases/tag/v2.3), [v2.2](https://github.com/va3fod/brimstone-outpost/releases/tag/v2.2), [v2.1](https://github.com/va3fod/brimstone-outpost/releases/tag/v2.1), [v1.1](https://github.com/va3fod/brimstone-outpost/releases/tag/v1.1), and [v1.0](https://github.com/va3fod/brimstone-outpost/releases/tag/v1.0) releases.

## What's inside
- Five sectors: **Outpost Gate, Coolant Works, The Foundry, Ashen Halls, Brimstone Core** (The Warlord).
- Weapons: Pulse Blade, Pulse Sidearm, Scattergun, Rotary Cannon, Rocket Launcher.
- Red, blue and yellow keycards; medkits, armor, ammo crates, and explosive canisters.
- Graphics quality: Ultra (full lighting + fog), High (balanced 60 FPS), or Performance.
- Phone motion (IMU) with cruise and inertia for forward/back: push to accelerate and hold a cruise speed (a firmer or second push speeds you up further), pull to brake or reverse. Turning is **direct body-rotation tracking** — turn your body and phone left or right, and the view follows immediately and stops when you stop (default **4.5×** amplification, tunable from 1.0× to 12.0× under Graphics & Motion, with an Invert Turn Direction option). **Pitch-Tilt Crosshair Aim** (on by default) tilts the phone forward or back to aim up and down; STOP re-zeros the comfortable holding angle. Invert Pitch Aim and Invert Horizon Roll are also in Settings. Tap **STOP** to halt immediately (this also restarts gyro calibration). The IMU bar shows speed (SPD) and turn rate (TRN). Haptic pulses confirm motion changes.
- Virtual stick + drag look is available as a fallback under Graphics & Motion, where you can also tune body-turn amplification, the push/pull threshold, and **Earth-Gravity Horizon Lock** (on by default). Horizon lock keeps the 3D horizon level with the real ground in portrait or landscape, and the gyro applies an automatic zero-bias calibration so turning stays stable.
- In-game **How to Play & Motion** guide (HELP).

## How to play
Collect the keycards that open matching blast doors, fight through each sector, and use the spinning blue extraction portal to advance. In Sector 5 the portal stays sealed until The Warlord is defeated.

On a phone, tap **Deploy with Phone Motion (IMU)** on the title screen and allow motion sensors if prompted. You can switch to virtual stick + drag look anytime under Graphics & Motion.

## Controls
| | Desktop | Phone (touch) | Phone (IMU motion) |
|---|---|---|---|
| Move | W A S D (Shift = sprint) | Left thumb joystick | Push to accelerate and cruise; pull to brake, then pull again to go backward |
| Look / Aim | Mouse (click the 3D view to lock the cursor) or arrow keys | Drag on the right side | Turn your body and phone left or right; tilt the phone to aim up and down (amplification is tunable in Settings) |
| Fire | Click or Space | FIRE | FIRE |
| Open doors / exit | E or F | USE | USE |
| Switch weapon | 1–5 or mouse wheel | WPN | WPN |
| Minimap | M | MAP | MAP |
| Pause | P or Esc | Pause | Pause |
| Halt motion | — | — | STOP |
| Help | — | HELP | HELP |

The repository keeps its original name (`brimstone-outpost`) so the play link stays the same.

Made by Val, VA3FOD
