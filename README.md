# Zoran's Modern FPS

*Zoran's Shooter: Modern Edition — made with Gemini*

A WebGL 3D first-person shooter for **phone** and **desktop**. Five sectors of keycard-and-combat action, sculpted PBR enemies, dynamic lighting, quality settings, and optional phone motion (IMU) controls with haptic feedback.

**▶ Play:** https://va3fod.github.io/brimstone-outpost/

Use that https link (not a file opened from disk) if you want phone motion controls and vibration. Browsers usually allow those only on a secure site after you tap Deploy with Phone Motion. The game loads Three.js from a CDN, so a network connection is needed.

The previous path [zoran_shooter_modern.html](https://va3fod.github.io/brimstone-outpost/zoran_shooter_modern.html) still works; it is a small redirect to the same game. `index.html` is the only copy of the game.

This V2.1 release replaces the earlier Grok-built V1.1 game on this site. Older versions remain in git history and in the [v1.0](https://github.com/va3fod/brimstone-outpost/releases/tag/v1.0) and [v1.1](https://github.com/va3fod/brimstone-outpost/releases/tag/v1.1) releases.

## What's inside
- Five sectors: **Outpost Gate, Coolant Works, The Foundry, Ashen Halls, Brimstone Core** (The Warlord).
- Weapons: Pulse Blade, Pulse Sidearm, Scattergun, Rotary Cannon, Rocket Launcher.
- Red, blue and yellow keycards; medkits, armor, ammo crates, and explosive canisters.
- Graphics quality: Ultra (full lighting + fog), High (balanced 60 FPS), or Performance.
- Phone motion (IMU): push the phone forward to walk, pull it toward you to step back, and turn with your wrist. Tap **ZERO** to recenter. Haptic pulses confirm a forward or backward stride.
- Virtual stick + drag look is available as a fallback under Graphics & Motion, where you can also tune turn sensitivity and the push/pull threshold.
- In-game **How to Play & Motion** guide (HELP).

## How to play
Collect the keycards that open matching blast doors, fight through each sector, and use the spinning blue extraction portal to advance. In Sector 5 the portal stays sealed until The Warlord is defeated.

On a phone, tap **Deploy with Phone Motion (IMU)** on the title screen and allow motion sensors if prompted. You can switch to virtual stick + drag look anytime under Graphics & Motion.

## Controls
| | Desktop | Phone (touch) | Phone (IMU motion) |
|---|---|---|---|
| Move | W A S D (Shift = sprint) | Left thumb joystick | Push the phone forward; pull it toward you to go back |
| Look / Aim | Mouse (click the 3D view to lock the cursor) or arrow keys | Drag on the right side | Wrist turn left / right |
| Fire | Click or Space | FIRE | FIRE |
| Open doors / exit | E or F | USE | USE |
| Switch weapon | 1–5 or mouse wheel | WPN | WPN |
| Minimap | M | MAP | MAP |
| Pause | P or Esc | Pause | Pause |
| Recenter motion | — | — | ZERO |
| Help | — | HELP | HELP |

The repository keeps its original name (`brimstone-outpost`) so the play link stays the same.

Made by Val, VA3FOD
