# OVERPRINT architecture

## Run the Dojo

Use Node 26 and `npm ci`, then `npm run dev`. Open `/?room=dojo&debug&fps&mute` on the printed URL.
Click the Dojo or press WASD to capture the mouse for continuous turns. L retries capture. Arrows and the right stick also steer the camera. Scroll to zoom. Esc pauses and releases the cursor. Click Resume or press Esc again to return.
After mouse capture, tap LMB or gamepad X for Bare Fists (Jab → Cross → Hook, hold 14 ticks for Breaker). Tap RMB or gamepad Y for Katana sweeps (Draw Cut → Cross Cut → Iai Sweep), hold 8 ticks for Rising Cut (keep holding to pursue airborne), tap in mid-air for a 3-hit Air Rave, or hold 11 ticks in mid-air for Helm-Breaker. Tap Q, Mouse4 or RT for auto-targeted Dual Pistols Snap Shots (air-suspend and cyan-interrupt), or hold 12 ticks for a Twin Burst (hits up to 2 targets); melee hits, Enemy Steps, parries and perfect dodges reload chambers. Press Space or RB to jump or Enemy Step. A directional or locked strike closes to weapon range; neutral strikes assist within 3.5 m in front.
Both drills start with soft targeting. A pale ring previews your target. Steer to choose a target, or release movement to prioritize an attacking Grunt. Hold E or R3 for hard lock. The cyan marker persists until you release it, the target drops or the gap exceeds 10 m.
Movement and dodges are camera-relative. Manual look takes priority for 1.5 seconds. Hard lock can then ease the horizontal view around if the target leaves the middle 65% of the screen or crosses behind you.
G, D-pad right or the pause menu switches between the dummy and Grunt. T or D-pad down rematches. V or D-pad left toggles a second practice dummy and restarts the drill. With two targets and hard lock, scroll or flick the right stick horizontally to switch. Scroll zooms when unlocked or training with one target. Add `&opponent=grunt&extra` for both.
Use F / LB against a cyan swing. The final 8 ticks (gold) give a perfect parry, 9–16 give a deflection, and 17–22 give a partial block. Parry turns toward the attacker even while locked elsewhere. Evade vermilion rushes with Shift / A and a direction. Without steering, dodge sideways. A last-moment dodge earns 21 ticks of Slip-Time.
The debug overlay shows position, speed, world-space movement, held actions and buffered taps.

| Module | Responsibility |
| --- | --- |
| `src/main.ts` | Own the fixed-step accumulator, ordered frame systems and teardown. |
| `src/input.ts` | Sample KBM and standard gamepads into actions once per tick. |
| `src/sim/game.ts` | Own run state, ordered step systems, RNG, reset and inspection snapshots. |
| `src/sim/combat.ts` | Step melee attacks, plunges, and jump/Enemy Step. |
| `src/sim/guns.ts` | Step Dual Pistols auto-targeting, air-suspend, bursts, and chamber refills. |
| `src/sim/hits.ts` | Resolve hit shapes, vertical reactions, knockback, and impact events. |
| `src/sim/targeting.ts` | Score assisted strikes, acquire a hard lock and cycle between practice targets. |
| `src/sim/defense.ts` | Own player parry, deflect, block, dodge and hurt state. |
| `src/sim/physics.ts` | Step target vertical/knockback motion and capsule separation. |
| `src/sim/enemies/grunt.ts` | Run the single-opponent drill, attack reads and health. |
| `src/sim/movement.ts` | Integrate planar velocity, heading and distance. Slide the capsule footprint against solid boxes. |
| `src/sim/weapons/` | Resolve slot indices, stats and granted abilities at run creation. |
| `src/sim/stages.ts` | Store plain stage, room, prop and wave definitions in metres. |
| `src/render/` | Lazy-load room art by ID, control the camera and dispose GPU resources. |
| `src/events.ts` | Deliver typed sim outputs to presentation, audio and in-memory profile listeners. |
| `src/ui/` | Display browser frame rate and input state. |

## Combat contracts

- One `game.step(inputsByPlayer)` advances exactly 1/60 second. IDs index the input array. Missing input is neutral. World coordinates use +Y up and −Z forward.
- WASD / left stick supply movement. Fists use LMB/X. Blade uses RMB/Y. Gun uses Q or Mouse4/RT. Jump uses Space/RB. Hard lock uses E/R3. Parry, dodge and finisher use F/LB, left Shift/A and R/B.
- A press survives release between ticks. At tick T, a tap is eligible on [T, T+7). Consume it once when the move permits. Keep reading input during hitstop.
- The sim owns motion, timing and hits. Presentation may interpolate poses. Renderers and subscribers must never mutate run state. Reset ends the current run and emits its summary.
- The view converts movement to world axes before stepping. Record those inputs for replay. The presentation interpolates fixed poses and drives the gait from distance traveled. The dummy starts at the room focus point and carries the lock marker through knockback.

## Inspection

`window.__game.step(n)` pauses and advances n ticks. Use `pause()`, `resume()`, `reset()`, `tick` and `snapshot()` for repeatable drills.
Reset preserves pause state and live tuning. Use `snapshotRuntimeConfig()` before changing `config`, then `restoreRuntimeConfig(snapshot)`. Base stats resolve on the next reset.

## Development handoff

Phase 1E (Dual Pistols auto-targeted Snap Shots, air-suspend, cross-room cyan interrupts, Twin Burst dual-target split, Chamber/Heat melee-reload loop, tracers, bursts, audio, and HUD) is complete. Next is Phase 1F (Flash-Swap hitstop cancels) before the ten-minute Dojo feel gate. Keep Phase 2 behind that gate.
