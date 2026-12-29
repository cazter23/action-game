# OVERPRINT decisions

## Simulation owns combat
Run fixed 60 Hz steps with seeded randomness and per-player actions.
Keep devices, rendering, audio and profile storage outside the simulation.
Drive procedural and future Blender rigs from the same simulation timing.
This keeps headless verification independent of WebGL and animation playback.

## One action per weapon category
Bind fists, blade and gun independently on keyboard/mouse and gamepad.
Resolve the active weapon through a slot in an array-backed loadout.
Start with one entry per slot and tune KBM first.
Defer additional weapons and mid-stage selection until the armory phase.
