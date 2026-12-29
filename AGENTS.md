# OVERPRINT

## 1. Vibe & Core Loop

Third-person crowd combat (*Arkham* × *DMC*) in a sun-bleached graphic-novel zine city. Keep silhouettes and threats legible against warm paper, deep ink shadows, and vermilion/cyan combat accents.
Give each weapon a dedicated action: Fists lunge and break guards, Blades launch and juggle, smart auto-targeted Guns sustain combos and interrupt distant threats.
Parry cyan/gold flashes, dodge/vault vermilion flashes, and Flash-Swap during hitstop. Reward variety with Flow (`COLD → SPARK → REDLINE → OVERPRINT`).
**Phase 1 gate:** Do not start Phase 2 until 10 minutes of Dojo play (Bare Fists, Katana, Dual Pistols, Dummy, Grunt) feels genuinely great.

## 2. Commands & Debug URLs

```bash
npm run dev                  # Vite dev server (open /?room=dojo&mute)
npm run typecheck            # incremental tsc --noEmit (guarded heap)
npm run lint                 # Biome check
npm run test -- <file>       # targeted test file(s); 1–4 files skip lock
npm run check:fast           # sequential: typecheck && lint && fast tests && build
npm run check:full           # sequential: fast checks + slow combat sims
npm run build                # production Vite build (no local sourcemaps)
```

- **Always open the game with `?mute`** — any synthetic key/pointer event starts audio and blasts the owner's speakers.
- **Debug flags:** `?room=dojo`, `?debug`, `?fps`, `?mute` (combinable, e.g. `/?room=dojo&debug&fps&mute`).
- **Browser inspection:** Use `window.__game` — wait/step on sim time, never wall-clock time. Inspect screenshots for scale, silhouettes, floating, and z-fighting.
- **Resource hygiene:** Always run tests/builds via `npm run ...` (never bare `vitest`/`tsc`), chain sequentially with `&&`, and stop dev/preview servers and headless browsers immediately after checking.

## 3. Architecture Map & Extension Recipes

```text
src/main.ts      Thin browser shell (~100 LOC): boot, loop, dispose
src/sim/         Pure 60 Hz deterministic sim: combat, motion, weapons/, enemies/, director, stages
src/render/      Three.js scene, assets.ts (toon/ink shader), camera modes, trails, lazy stage plugins
src/audio/       Event-driven Web Audio SFX + adaptive Flow music stems
src/ui/          Vanilla DOM/CSS HUD, Flow stamp, menus (AbortController per screen)
src/meta/        Profile save, unlocks, challenges, skill tree (consumes SimEvents + RunSummary)
tests/           Vitest headless suites (fast + slow)     scripts/  guard.mjs (16 GB RAM lock)
```

- Compose ordered Node-safe `stepSystems` and browser `frameSystems` over a typed `EventBus<GameEvents>`.
- Step `sim.players[]` with per-player `ActionInput` from the KBM/gamepad mapper. Derive stats and abilities in `resolvePlayerBuild(base, loadout, skills, modifiers)`.
- Pass 100% JSON-serializable `StageDef`, `RoomDef`, and `WaveDef` data into game creation. Keep cosmetics and camera modes outside `src/sim/`.
- **Add a weapon:** Register a data module in `src/sim/weapons/` under `WEAPONS`; resolve array-backed slots via `getActiveWeapon(player, slot)`; test move data/cancels; never branch on weapon IDs in core combat.
- **Add an enemy:** Define behavior, telegraphs, and attack windows in `src/sim/`; route attack permission and target selection through the Attack-Token Director; test timing/limits and check readability in the Dojo.
- **Add a room:** Define collision, spawns, waves, and `props[]` in room data; register new prop kinds in `PROP_TYPES`; link to its stage and verify entry, reset, and disposal.

## 4. Hard Engineering Rules

- **Coordinates:** `1 unit = 1 m`, `+Y` up, yaw `0` faces `-Z` (standard Three.js forward). Normalize Blender `.glb` exports to match in `src/render/assets.ts`.
- **Types & modularity:** Strict TypeScript with zero `any`, pinned Three.js, and Biome. Keep files under ~600–800 LOC; split before adding another subsystem.
- **Pure sim:** `src/sim/` runs deterministic 60 Hz ticks with seeded `createRng(seed)` — zero `Math.random()`, `three`, `window`, or `document` imports (enforced by test).
- **Combat feel & input:** Custom kinematic collision and plain hit volumes (no Rapier/Matter). Buffer actions ~120 ms with explicit cancel windows. Action-based input only; no raw keys in `src/sim/`.
- **State & config:** Read mutable per-area `*Config.ts` at use time (`snapshotRuntimeConfig`/`restoreRuntimeConfig`). Every new mutable field must reset cleanly on restart/room-change/pool-reuse (enforced via `resetSteps`/`saveSteps` tests).
- **Rendering, DOM & assets:** Zero per-frame `THREE` allocations. Apply the shared toon/ink shader in `src/render/assets.ts`. Dispose stage resources via `disposeScene()` (`userData.appLifetime` for shared assets). Scope screen listeners with an `AbortController`. Keep `.glb`s ~100–300 KB and audio `.mp3`/`.ogg` only.
- **16 GB RAM / 20-thread guard:** All heavy jobs run through `scripts/guard.mjs` (machine-wide lock, capped V8 heaps, `maxWorkers: 2` / auto-throttle to `1` under 2 GiB free, `nice -n 10` — spec in `docs/CONCEPT.md` §8.6). Never bypass it or overlap heavy commands.

## 5. Three-Lane Verification

| Lane | Scope | Local Checks |
| --- | --- | --- |
| **1 · Tweak** | Tuning, shader/art, copy, isolated fix | `npm run typecheck` + only the 1–2 touched test files. No build, no full suite, no doc edits. |
| **2 · Feature** | Weapon, enemy, room, HUD, camera, FX | Touched tests while iterating; `npm run check:fast` **once** at the end. |
| **3 · Core sim** | Combat states, hitstop, cancels, collision, director, saves | `npm run check:full` **once** at the end. |

- Never rerun a passing suite on unchanged code. **Never loosen a test threshold to make a failing test pass.** Report honestly what you verified and what you didn't.
- Unit-test pure `src/sim/` logic and invariants only; validate feel and visuals in the Dojo. GitHub Actions `checks.yml` runs full checks on pushes/PRs.

## 6. Git & Worktree Reminders

- Default to `main` for one agent. Ask upfront before Lane 3 or parallel work; use separate worktrees/branches only for concurrent agents or risky Lane 3 rewrites.
- Never auto-commit or auto-push. Keep a consistent Git identity. Target one logical feature or subsystem per commit (~5–20 files).
- End every turn with `git status --short`. Suggest a checkpoint commit after a verified playable feature/milestone, at **≥15 dirty files**, or when **2+ unrelated features** mix.
- After merging or spotting stale worktrees or merged local branches, remind the user to clean up with `git worktree remove` and `git branch -d`.

## 7. Lean Docs Index ("Read Little, Write Less")

- `AGENTS.md` (this file) — single source of truth (≤100 lines); `CLAUDE.md` and `GEMINI.md` are 2-line `@AGENTS.md` pointers.
- `docs/CONCEPT.md` — combat, art mockups, scope caps, extensibility seams, and phase checklist.
- `docs/ARCHITECTURE.md` — short module table and combat contracts (search for the section you need; don't read whole).
- `docs/DECISIONS.md` — 5-line entries for hard-to-reverse choices only.
- Keep only these 4 docs; skip devlogs, changelogs, task/test ledgers, and stat dumps. Save visual review screenshots in gitignored `.review/`.
