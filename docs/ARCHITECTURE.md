# OVERPRINT architecture

## Run the Dojo

Use Node 26 and `npm ci`, then `npm run dev`. Open `/?room=dojo&debug&fps&mute` on the printed URL.
Drag, use arrows or move the right stick to look. L toggles captured mouse look, Esc releases it and the wheel zooms.
E, middle click or R3 toggles focus on the center stamp. Approach within 0.9 m to release. T or Reset restarts the Dojo.
The debug overlay shows position, speed, world-space movement, held actions and buffered taps.

| Module | Responsibility |
| --- | --- |
| `src/main.ts` | Own the fixed-step accumulator, ordered frame systems and teardown. |
| `src/input.ts` | Sample KBM and standard gamepads into actions once per tick. |
| `src/sim/game.ts` | Own run state, ordered step systems, RNG, reset and inspection snapshots. |
| `src/sim/movement.ts` | Integrate planar velocity, heading and distance. Slide the capsule footprint against solid boxes. |
| `src/sim/weapons/` | Resolve slot indices, stats and granted abilities at run creation. |
| `src/sim/stages.ts` | Store plain stage, room, prop and wave definitions in metres. |
| `src/render/` | Lazy-load room art by ID, control the camera and dispose GPU resources. |
| `src/events.ts` | Deliver typed sim outputs to presentation, audio and in-memory profile listeners. |
| `src/ui/` | Display browser frame rate and input state. |

## Combat contracts

- One `game.step(inputsByPlayer)` advances exactly 1/60 second. IDs index the input array. Missing input is neutral. World coordinates use +Y up and −Z forward.
- WASD / left stick supply movement. Fists, blade and gun use LMB/X, RMB/Y and Q or Mouse4/RT. Parry, dodge and finisher use F/LB, left Shift/A and R/B.
- A press survives release between ticks. At tick T, a tap is eligible on [T, T+7). Consume it once when the move permits. Keep reading input during future hitstop.
- The sim owns motion, timing and hits. Presentation may interpolate poses. Renderers and subscribers must never mutate run state. Reset ends the current run and emits its summary.
- The view converts movement to world axes before stepping. Record those inputs for replay. The presentation interpolates fixed poses and drives the gait from distance traveled. Phase 1A uses a floor anchor until enemy targeting exists.

## Inspection

`window.__game.step(n)` pauses and advances n ticks. Use `pause()`, `resume()`, `reset()`, `tick` and `snapshot()` for repeatable drills.
Reset preserves pause state and live tuning. Use `snapshotRuntimeConfig()` before changing `config`, then `restoreRuntimeConfig(snapshot)`. Base stats resolve on the next reset.
