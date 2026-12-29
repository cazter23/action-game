---
name: review-diff
description: >-
  Adversarial review and hardening pass for uncommitted diffs in OVERPRINT.
  Use when the user says a diff is done and asks to review it, fix bugs, edge cases,
  and weak implementations, clean up completed specs, and report back.
---

# Review Diff & Fix Pass

Run a thorough, adversarial review of the current working-tree diff in **OVERPRINT**, fix every real bug, edge case, or weak implementation directly, add regression tests, clean up finished specs, and verify via the repo's guarded scripts.

## Workflow

1. **Inspect the diff & active spec:**
   - Run `git status --short` and `git diff` (plus read any untracked implementation files).
   - If a matching `docs/*-spec.md` exists, check every constraint, non-negotiable invariant, and edge case against the actual diff.
   - Read surrounding context in modified files — never judge a hunk in isolation.

2. **Audit for bugs, edge cases & weak implementations:**
   Check every layer touched by the diff against OVERPRINT's high-signal failure modes:
   - **Architecture, Purity & Seams (`AGENTS.md`):**
     - `src/sim/**` must never import `three`, touch `window`/`document`/`localStorage`, or call `Math.random()` (use seeded `createRng(seed)`).
     - Strict TypeScript with zero `any`; Biome clean; flag any file creeping past ~600–800 LOC.
     - No hardcoded weapon-ID branches in core combat; respect `sim.players[]`, array-backed loadouts (`getActiveWeapon`), `WEAPONS` / `PROP_TYPES` registries, `resolvePlayerBuild`, and JSON-serializable `StageDef`/`RoomDef`/`WaveDef` data.
     - Keep cosmetics and camera modes outside `src/sim/`.
   - **Combat Sim, State & Determinism:**
     - Fixed 60 Hz tick, plain hit volumes, ~120 ms input buffering, explicit cancel/hitstop windows, and Attack-Token Director attacker limits.
     - Every new mutable field in sim state must reset cleanly on restart/room-change/pool-reuse and declare its `resetSteps` / `saveSteps` entry.
     - Mutable per-area `*Config.ts` values must be read at use time (never cached once at module load) and respect `snapshotRuntimeConfig`/`restoreRuntimeConfig`.
   - **Timing, Re-entrancy & Input Edge Cases:**
     - Rapid repeated inputs (spamming Parry/Dodge/Flash-Swap, double-taps, pause/Esc/tab-blur mid-hitstop or mid-transition) must never leak timers, stick overlays open, or desync paused/buffered input state.
     - Action-based input only — no raw keycodes in `src/sim/`.
   - **3D Rendering, Toon/Ink & GPU Hygiene:**
     - Coordinates: `1 unit = 1 m`, `+Y` up, yaw `0` faces `-Z`; Blender `.glb` exports normalized in `src/render/assets.ts`.
     - Zero per-frame `THREE` allocations; apply shared toon/ink materials via `src/render/assets.ts`; dispose per-stage resources via `disposeScene()` (`userData.appLifetime` for shared assets); never mutate shared cached materials.
     - Check silhouette legibility against the Sun-Bleached Ink-Print palette, clipping/floating/z-fighting, and make sure moving actors switch off static-only shadow/redraw shortcuts.
     - If doing a browser check, **always open with `?mute`**, step on `window.__game` sim time (never wall-clock), save any temp shots to gitignored `.review/`, and close dev/preview servers and headless browsers immediately after.
   - **UI, Audio & Teardown:**
     - Every UI screen/overlay must scope its listeners with an `AbortController` and abort on teardown.
     - Any panel/overlay using `display: flex` or `display: grid` must respect `[hidden] { display: none; }` and reduced-motion fallbacks must not freeze at `opacity: 0`.
     - Audio and comic VFX must subscribe to typed `SimEvent`s — watch for stacked/duplicate audio cues on the same transition.
   - **Dead Code & Asset Bloat:**
     - Remove unused CSS rules, dead draft helpers, stale comments, or stray temp files; verify `.glb`s stay lean (~100–300 KB) and audio is `.mp3`/`.ogg` only.

3. **Fix & Add Regression Tests:**
   - Fix all real bugs, edge cases, and weak implementations cleanly.
   - Add targeted pure-sim regression tests for each non-trivial fix. **Never loosen an existing test threshold to make a failing test pass.**

4. **Clean Up Completed Specs:**
   - Remove any temporary `docs/*-spec.md` whose implementation is now verified (never delete `docs/CONCEPT.md`, `docs/ARCHITECTURE.md`, or `docs/DECISIONS.md`).

5. **Verify (Proportional & 16 GB-Safe):**
   - Always run through `npm run ...` (backed by `scripts/guard.mjs`) — never bare `vitest`/`tsc` and never overlap heavy jobs:
     - Lane 1 (small isolated fix): `npm run typecheck` + touched test file(s).
     - Lane 2 (feature diff): `npm run check:fast` once at the end.
     - Lane 3 (core sim / combat states / collision / director / saves): `npm run check:full` once at the end.
   - Never rerun a passing suite on unchanged code. Never `git commit` or `git push` unless the user explicitly asks.

6. **Report Back Concisely:**
   - List each bug/weakness fixed with clickable `file://` links, note any deleted temp specs, report exact verification commands & results honestly, and end with a `git status --short` checkpoint reminder if appropriate.
