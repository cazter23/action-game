# Action Game — Concept & Scope Spec (Working Draft)

> **Working Title:** *OVERPRINT* (tentative — repo `action-game`)
> **Genre:** Third-Person Character Action (*Batman: Arkham* × *Devil May Cry*)
> **World & Tone:** Graphic-Novel Zine City (*Hi-Fi Rush* × *Samurai Champloo* × *DMC*) — high-swagger, loud comic energy, slanted boss title cards, graphic `BREAK!` / `CLANG!` impact bursts, funk-punk / hip-hop breakbeats
> **Tech Stack:** TypeScript (strict), Three.js, Vite, Vitest, Biome, Blender (`.glb` hero assets), Go desktop launcher + GitHub Pages

---

## 1. Core Fantasy & Combat Pillar

A tight, high-craft third-person character action game fusing **Arkham’s 1-vs-many rhythmic crowd flow & counters** with **Devil May Cry’s expressive offense, launches, air juggles, and weapon-switch cancels** — powered by an original **4-Tier Ink/Flow Escalation** system tied directly to the art direction.

### The Interlocking Weapon Triad
You carry **1 Fist + 1 Blade + 1 Gun** (a 3-slot loadout — **tentatively selected pre-stage**, wired behind a clean slot-swap interface so mid-stage quick-swap can be added later if desired). Every category has its own dedicated button and mechanical job so switching mid-combo has zero friction:

- **Fists *(Flow, Counters & Crowd Control)*:** Fast magnet-lunge strikes across the arena, heavy guard-breaks, and bowling-ball knockbacks / wall-bounces.
- **Blades *(Reach, Launch & Air Raves)*:** Wide crowd cleaves, upward launchers, aerial juggles, and slamming helm-breakers.
- **Guns *(Combo Glue, Interrupts & Punctuation)*:** Smart Arkham/DMC auto-targeting (not manual aiming) — suspends juggled enemies mid-air, snap-interrupts distant enemies winding up attacks across the room without dropping your melee chain, and delivers Gun-Kata / burst finishers.

---

## 2. Core Gameplay Systems

### 2.1 Controls & Offense Flow *(Option A — Dedicated Button per Category)*
- **Effortless style** — Basic taps should produce satisfying sequences at a comfortable rhythm.
- **Expressive freedom** — Improvise across weapons. Ground light hits share progression, pistol hits extend it, and aerial chains retain their own finishers.
- **Optional mastery** — Precise timing enhances attacks. Ordinary switches already work on hit without a timing challenge.

No stance-swapping key to track in a 10-enemy brawl — every weapon category is one press away:

- **Fists** *(Gamepad `X` / KBM `LMB`)*: **Tap** = fast freeflow combo · **Hold** = heavy guard-break / knockback blow.
- **Blade** *(Gamepad `Y` / KBM `RMB`)*: **Tap** = wide crowd sweep · **Hold** = upward **Launcher** (keep holding to rise into an Air Rave) · **Air** = **Helm-Breaker** slam.
- **Guns** *(Gamepad `RT` / KBM `Q` or `Mouse4`)*: **Tap** = smart auto-targeted snap-shot (locks onto current target or nearest enemy winding up an attack) · **Hold** = weapon-specific burst / Gun-Kata move.
- **Parry / Counter** *(Gamepad `LB` / KBM `F`)*
- **Dodge / Vault** *(Gamepad `A` / KBM `Shift`)*
- **Jump / Enemy Step** *(Gamepad `RB` / KBM `Space`)*
- **Hold focus** *(Gamepad `R3` / KBM `E`)*
- **Overdrive Finisher (Phase 2)** *(Gamepad `B` / KBM `R`)*

**Directional Magnet-Lunge:** Pressing Fists or Blade while holding a direction closes the gap in that direction within weapon range (6 m for Bare Fists, 3.8 m for Katana), keeping crowd flow effortless.

**Zip Punch / Zip Cut** — Beyond normal reach, lock onto a grounded opponent within 14 m (or move toward one within 8 m unlocked) and tap Fists or Blade to rush into the next strike. After a pistol hit, release movement and tap melee during the combo to rush that target without locking. Holds keep their regular heavy attacks.

**Enhanced Flash-Swap (Phase 1E):** Pressing a *different* weapon button during the **hitstop freeze-frame** (50–80 ms on impact) cancels recovery directly into a cross-weapon transition move:
- **Fists → Blade:** Instant rising launch slash.
- **Blade → Guns:** Acrobatic backflip + air-suspend volley.
- **Guns → Fists:** Rocket zip-punch straight into whoever you just shot.

### 2.2 Defense & Counter Triangle
Three unmistakable defensive reads — zero ambiguity:
- **Parry / Counter** → Beats **Electric Cyan/Gold-flash** melee attacks. Deflects the blow with a clash spark + micro slow-mo, cracks posture, and redirects the attacker.
- **Dodge / Vault** → Beats **Vermilion Red-flash** unblockable charges, grabs, and gunfire. A **Perfect Dodge** triggers 0.35s of *Slip-Time* slow-mo and cools/reloads Guns. Vaulting *over* a Shield Heavy puts you behind their guard.
- **Interrupt Shot (Guns)** → Snap-shooting a Marksman’s laser lock-on or a Tactician channeling a buff cancels them from across the room *without* dropping your melee chain.

### 2.3 Posture, Stagger & Kinematic Crowd Pinball
- Heavier enemies (Shields, Duelists, Juggernauts, Bosses) have a **Posture / Guard bar** alongside HP. Light slashes chip HP slowly; **Fists, Parries, and Shotguns shatter Posture**, triggering a 3-second **Stagger** where even heavy enemies become launchable and juggleable.
- **Crowd Pinball (Simple Kinematic State, No Heavy Ragdolls):** Heavy knockbacks put enemies into a clean deterministic `KNOCKED_BACK` velocity state (~0.4s):
  - Overlapping another enemy **bowls/interrupts** them.
  - Hitting a wall or pillar AABB triggers a **Wall-Bounce** pop right back into combo range.
  - Crossing a railing/ledge triggers an instant **Ring-Out** + big Flow spike.
  - *(Implemented cleanly in Phase 2 after Phase 1 core combat is locked.)*

### 2.4 4-Tier Ink/Flow Escalation & Combo Multiplier *(Original Replacement for DMC Letter Ranks)*
Instead of a `D → SSS` letter ladder, combat variety drives a **Combo Multiplier (`×1`, `×5`, `×15`, `×30+`)** and **4 visual/audio Flow Tiers** tied straight to the Sun-Bleached Ink-Print aesthetic:
- Repeating the exact same move stalls the meter; weaving Fists, Blades, Guns, Parries, Flash-Swaps, Air Juggles, and Ring-Outs spikes it. Taking a hit drops 1–2 tiers (not an instant reset to zero).
- **Tier 0 — COLD:** Clean sun-bleached paper, concrete, and black ink.
- **Tier 1 — SPARK:** Ink outlines sharpen; percussion/drums kick in; faster Overdrive charge.
- **Tier 2 — REDLINE:** Dodges leave ink afterimages; vermilion slash smears widen; bass/lead stems kick in.
- **Tier 3 — OVERPRINT:** Sky deepens toward sunset vermilion; full soundtrack; heavy finishers trigger **2-frame black-and-vermilion comic impact frames**.

### 2.5 Gun Resource Loop *(Zero Floor Ammo, Zero Corner-Camping)*
- Guns run on a sleek **Chamber / Heat gauge** (no ammo pickups on the floor) that **instantly reloads/cools whenever you land Melee hits, Parries, or Flash-Swaps**.
- Keeps shooting always available mid-combo while preventing passive corner-camping.

### 2.6 Aggressive Health & Overdrive Finishers
- **Rally Sliver:** Taking damage leaves a brief recoverable sliver of health you can win back by landing clean melee hits or a Parry within ~3 seconds.
- **Overdrive Finishers:** Higher Flow tiers charge your Overdrive gauge faster; spend a bar on a stylish 1.5-second **Finisher** (*Gun-Kata Room Sweep*, *Ink-Slash Execution*, *Ground-Shatter Slam*) that relieves pressure and **restores a chunk of health**.
- **Between-Room Breather:** Clearing a room grants a small top-up heal scaled by your Flow tier.

---

## 3. 3×3 Weapon Roster (v1.0 Hard Cap: 9 Weapons)

3 categories × 3 distinct weapons = **27 playstyles** from 9 data-driven weapon modules (`src/sim/weapons/`). No stat reskins — each weapon changes cadence, physics, and one signature move.

| Category | Starter *(Phase 1)* | Unlockable A *(Phase 3)* | Unlockable B *(Phase 3)* |
|---|---|---|---|
| **Fists** | **Bare Fists / Wraps** — Balanced Arkham freeflow, forgiving parry, crisp knockback | **Brass Knuckles** — Slower, shatters shields/posture, heavy wall-bounce physics | **Kickboxing / Greaves** — Low crowd sweeps + vault-kicks that bounce *you* airborne |
| **Blades** | **Katana** — Clean DMC workhorse: wide cleaves, launcher, helm-breaker | **Dual Katanas** — Fast multi-hit flurries, spinning aerial juggles, rapid Flow gain | **Combat Dagger** — Zero-lag precision, counter/backstab crits, **throw-and-blink** teleport |
| **Guns** | **Dual Pistols** — Snappy semi-auto, sustains air juggles, cross-room interrupts | **Dual SMGs** — Hold-to-spray crowd stall, high hit-count, 360° Gun-Kata burst | **Sawed-Off Shotgun** *(or Heavy Revolver)* — Point-blank shield breaker, crowd blast, air-recoil jump |

---

## 4. Game Structure — Tight Linear Raid Stages (Model A)

Inspired by *Sifu* and *DMC* missions (no open world; v1.0 focuses on tight weapon unlocks, with clean Day-1 seams for optional RPG-lite / move-tree progression later):

- **Training Dojo (Day 1):** Instant-access combat lab with dummies, enemy spawners, and live frame/Flow feedback.
- **4 Handcrafted Linear Raid Stages (v1.0 Cap):**
  - Each stage is ~6–10 minutes: **3–4 connected combat rooms** (short 5–10 sec atmospheric transitions between rooms, slow-mo final knockout on each room) culminating in a **custom Boss**.
  - Environmental combat toys in arenas (railings, wall-bounce pillars, elevated ledges).
  - Light, punchy, diegetic story framing (brief dossier / sharp boss one-liners, zero bloated cutscenes).
  - End-of-stage **Performance Scorecard** (Peak Flow Tier, Time, Longest Combo, No-Hit medal) unlocking the other 6 weapons through meaningful milestones rather than stat grinding.
- **Endless Tower / Arena Mode:** Reuses stage rooms and bosses for pure score-attack replayability.

---

## 5. Enemy Ecosystem (6 Archetypes + 4 Custom Bosses)

### 6 Enemy Archetypes
1. **Grunt / Enforcer** *(Flow Fuel)* — Readable melee swings; keeps combos alive, juggle fodder, meter battery.
2. **Shield Heavy** *(Fist / Shotgun Check)* — Blocks light slashes & pistol rounds; cracked by heavy Fists/Brass Knuckles, Shotgun, or vault-over.
3. **Marksman / Gunner** *(Gun / Mobility Check)* — Elevated/backline laser-sight shooter; interrupted by snap-shot, Dagger blink, or kicking a Grunt into their line of fire.
4. **Blade Duelist** *(Parry & Spacing Check)* — Fast 2–3 hit strings; blocks careless mashing, rewards rhythmic parries and Flash-Swap punishes.
5. **Juggernaut / Bruiser** *(Red-Flash Dodge Check)* — Unblockable armored charges; forces clean dodges and heavy/wall-bounce staggers.
6. **Tactician / Disruptor** *(Target-Priority Check)* — Backline support buffing poise or lobbing hazards; forces aggressive dives through the crowd.

*(All crowds are governed by an **Arkham-style Attack-Token Director** in `src/sim/` so enemies circle, flank, and take clean turns instead of attacking on the same frame.)*

### 4 Handcrafted Raid Stages & 4 Custom Bosses (Noon → Vermilion Sunset)
A cocky, stylish rogue tearing through 4 eccentric print-house district bosses running the sun-bleached metro city:
1. **Stage 1 (Noon) — *Transit Zine Plaza*** *(sunlit concourse, concrete blocks, railings, giant red stamp-seal billboards)* → **Boss 1: *The Bouncer*** *(Heavy Press Enforcer — brass gauntlets, shockwave slams, cyan-parry vs. red-dodge fundamentals).*
2. **Stage 2 (Afternoon) — *Billboard Skyway*** *(elevated walkways, advertising scaffolds, pillars, sniper sightlines)* → **Boss 2: *Halftone*** *(Dual-SMG / Sniper Acrobat — acrobatic dashes, laser sightlines, suppressive volleys; tests gun interrupts & mobility).*
3. **Stage 3 (Golden Hour) — *The Ink Mill*** *(industrial print hall, hanging presses, pillars for wall-bounces)* → **Boss 3: *Razor Cut*** *(Flamboyant Dual-Blade Boss — oversized shades, blistering multi-hit strings, parries careless spam; tests rhythm & Flash-Swaps).*
4. **Stage 4 (Vermilion Sunset) — *The Press Tower*** *(sky-high rooftop tower, wind-whipped banners, 360° halftone sky)* → **Boss 4: *The Editor*** *(The Mirror / Mastermind — wields **Fists + Blade + Guns** across 3 escalating phases; *Vergil*-style finale).*

---

## 6. Art Direction — Sun-Bleached Ink-Print Zine (`#1 × #4` Hybrid)

![Concept Mockup — Sun-Bleached Ink-Print Combat](art-direction/concept-hybrid.jpg)
![World & Tone Mockup — OVERPRINT Graphic-Novel Zine](art-direction/concept-overprint.jpg)

- **Environment:** A stylized urban rooftop & transit city built like a living silkscreen comic zine — sun-drenched daylight-to-sunset architecture in a **desaturated warm paper, concrete, limestone, and heavy pitch-black sumi-e ink shadow** palette (3-band toon shader + subtle halftone skies & paper grain, giant vermilion stamp-seal billboards).
- **Selective Combat Color & Comic Juice:** Vivid color is reserved strictly for gameplay readability, hero identity, and graphic comic feedback:
  - **Vermilion / Blazing Orange:** Sword ink-brush smear arcs, protagonist accent (scarf/lining), `REDLINE / OVERPRINT` flares, red unblockable attacks, slanted zine boss title cards.
  - **Electric Cyan / Gold:** Parry telegraphs, gun muzzle sparks, Flash-Swap cancel rings, bold graphic impact bursts (`BREAK!`, `CLANG!`).
  - **Heavy Ink Black:** Crisp inverted-hull outlines + 2-frame black-and-vermilion comic impact frames on heavy finishers.
- **Audio / Music Vibe:** Punchy funk-punk / hip-hop breakbeats + sharp comic stings layering up across `COLD → SPARK → REDLINE → OVERPRINT`.

### Blender + Procedural Three.js Pipeline
- **Blender (via Blender MCP → `.glb`):** Protagonist rig, 9 weapons, 4 custom bosses, enemy gear/masks/shields, and 10–15 hero landmark props per stage. Keep meshes low-poly with vertex colors or small palette textures (~100–300 KB per `.glb`).
- **Procedural Three.js:** Arena floors, walls, ramps, pillars, collision volumes (fast layout iteration in code), plus all combat FX (slash ribbons, smear arcs, sparks, parry rings, laser sights).
- **Unified Shader Rule:** `src/render/assets.ts` strips incoming `.glb` materials at load time and applies the shared 3-band toon shader + ink outline pass so Blender assets and procedural geometry match seamlessly.

---

## 7. Tech Stack

- **Language & Build:** TypeScript (`strict`) + Vite.
- **3D Rendering:** Three.js (pinned version) with a shared 3-band toon shader, inverted-hull ink outlines, procedural slash ribbons/smear arcs, and lightweight post-fx (subtle paper grain, 2-frame comic impact flash).
- **Physics & Combat Sim:** **Pure custom kinematic `src/sim/` (no Rapier3D / Matter.js)** — deterministic 60 Hz capsule-vs-AABB/ramp collision, swept arc/sphere hitboxes, magnet-lunges, hitstop freeze-frames, kinematic `KNOCKED_BACK` crowd pinball/wall-bounce vectors, and tuned juggle gravity.
- **3D Models & Animation:** Blender (via Blender MCP) → compressed `.glb` loaded via `GLTFLoader` + `THREE.AnimationMixer` (cross-faded locomotion + snappy pose-locks during hitstop). `src/render/assets.ts` auto-applies the shared toon/ink shader on load.
- **UI & HUD:** Vanilla DOM + CSS + inline SVG (zero framework re-render overhead during 60 fps combat; crisp brush-stroke Flow Tier stamps and loadout cards).
- **Audio:** Event-driven Web Audio API (`SimEvent`s) with layered adaptive music stems (`.mp3`/`.ogg`, never `.wav`) scaling with Flow Tier (`COLD → SPARK → REDLINE → OVERPRINT`) plus pitch-varied impacts, parries, and gunshots.
- **Input:** Unified KBM + Gamepad action mapper with **~120 ms input buffering** and explicit cancel windows so inputs during hitstop/recovery never feel dropped.
- **Quality & CI:** Vitest (frame-data, cancel-window, Attack-Token Director, and `src/sim/` import-purity tests), Biome (formatting + linting), and GitHub Actions `checks.yml`.
- **Distribution:** GitHub Pages + reusable Go single-binary desktop launcher (`launcher/`).

---

## 8. Workflow & Agent Standards

### 8.1 Agent Entry Point (`AGENTS.md`)
- Single source of truth: **`AGENTS.md` (strictly ≤100 lines)** with 2-line `@AGENTS.md` pointer shims in `CLAUDE.md` and `GEMINI.md`.
- Contains only 7 high-signal blocks: Vibe & Core Loop, Commands & Debug URLs (`?room=dojo`, `?mute`, `?debug`, `?fps`, `window.__game`), Architecture Map + 3 Extension Recipes (*Adding a weapon / enemy / room*), Hard Engineering Rules, 3-Lane Verification Table, Git & Worktree Reminders, and Lean Docs Index.
- Explicitly excludes coordinate dumps, full stat tables, changelogs, and OS workarounds.

### 8.2 Proportional Testing (3-Lane Verification)
Never run the full suite for tiny edits, and **never re-run a suite that already passed on the same code**:
- **Lane 1 — Tweak** *(tuning numbers, shader/art tweaks, UI copy, small isolated fix)*: `npm run typecheck` + **only** the 1–2 touched test files. No build, no full suite.
- **Lane 2 — Feature** *(new weapon, enemy, room, HUD, camera/FX)*: touched tests while iterating; `npm run check:fast` (`typecheck` + Biome + fast tests + `build`) **once at the end**.
- **Lane 3 — Core Sim** *(combat state machine, hitstop/cancel windows, collision, Attack-Token Director, saves)*: `npm run check:full` (fast checks + slow combat sims) **once at the end**.
- Test pure `src/sim/` logic & invariants only (cancel windows, input buffering, max simultaneous attackers, weapon data validity, zero-Three.js import purity). Never unit-test feel or rendering — validate feel in the Dojo. GitHub Actions `checks.yml` runs the full safety net on push/PR.

### 8.3 Git Checkpoints & Worktree Policy
- **Target commit size:** One logical feature/subsystem (~5–20 files) — no micro-commits, no 100-file mega-commits.
- **Agent Reminder Rules:** Agents never auto-commit or auto-push, but check `git status --short` at the end of a turn and nudge you when:
  - A playable feature/milestone is finished and verified (*checkpoint ready*), **or**
  - The working tree hits **≥15 dirty files** or mixes **2+ unrelated features**.
- **Working Tree vs. Parallel Worktrees:** Default to working directly on `main` when running 1 agent at a time. Spin up a parallel worktree/branch **only** when running 2+ agents simultaneously or doing a risky Lane 3 rewrite. Agents proactively ask before Lane 3/parallel work and remind you to clean up (`git worktree remove` + `git branch -d`) immediately after merging or whenever stale worktrees/merged branches exist.

### 8.4 Minimal Documentation Policy ("Read Little, Write Less")
- **Keep only 4 lean docs:** `AGENTS.md`, `docs/CONCEPT.md`, `docs/ARCHITECTURE.md` (short module table + combat contracts), and `docs/DECISIONS.md` (one file of 5-line entries for hard-to-reverse choices).
- **Drop high-churn docs:** No `DEVLOG.md`, no `history.md`, no `folder-structure.md` or `tests.md` ledgers, no `TASKS.md` claim choreography, and no `docs/screens/` in git (temp review screenshots live in gitignored `.review/`).

### 8.5 Architectural Blueprint & Engineering Guardrails (Lessons from Prior 4 Games)
- **Pure `src/sim/` (`tac-fps` + `idiotgame`):** Zero `three`, `window`, or `document` imports (enforced by test); plain-object hit volumes; fixed 60 Hz deterministic tick; seeded `createRng(seed)` passed everywhere (zero `Math.random()` in `src/sim/`).
- **Composable System Loops (`ultra-radical-racing`):** Keep `main.ts` thin (~100 LOC). Split into ordered Node-safe `stepSystems` + browser `frameSystems` over a typed `EventBus<GameEvents>` (strict TS, zero `any`). Lazy-load per-stage art/prop plugins via dynamic `import()`.
- **Clean State, Config & Teardown (`URR` + `mall-zombies`):**
  - Per-area mutable `*Config.ts` read at use-time, with `snapshotRuntimeConfig` / `restoreRuntimeConfig` for live dev tuning.
  - Explicit `resetSteps` / `saveSteps` registry enforced by a test so no system leaks state across restarts.
  - `disposeScene()` with `userData.appLifetime` tagging to auto-dispose per-stage geometries, materials, textures, and shader uniforms.
  - Every UI screen/overlay uses an `AbortController` for `addEventListener` so teardown never leaks listeners.
  - Action-based input only; no per-frame `THREE` allocations.
- **No god-files:** Keep files under **~600–800 LOC**; split before adding another subsystem.
- **Lean `.git`:** Compressed audio (`.mp3`/`.ogg`, no multi-MB `.wav`s), small `.glb`s (~100–300 KB), Biome formatting/linting in CI, consistent git identity.

### 8.6 Memory-Safe Execution (16 GB RAM / 20-Thread Machine Guardrails)
Node/Vitest/Vite default to 19 workers on a 20-thread CPU, which saturates 16 GB RAM + `zram` when IDE/browser are open. Bake these defenses in from Phase 0:
- **Lightweight headless tests:** Because `src/sim/` imports zero Three.js/WASM, Vitest runs with `pool: 'threads'` and `maxWorkers: 2` locally (`4` in CI).
- **Hard V8 heap caps & fast incremental builds (`package.json` + `tsconfig.json`):**
  - `typecheck`: `NODE_OPTIONS=--max-old-space-size=1536 tsc --noEmit` with `"incremental": true` (`.tsbuildinfo` gitignored).
  - `build`: `NODE_OPTIONS=--max-old-space-size=2048 vite build` (`sourcemap: false` locally).
  - `test` / `test:full`: `NODE_OPTIONS=--max-old-space-size=1536` + `maxWorkers: 2`.
- **Machine-wide heavy-job guard (`scripts/guard.mjs`):** Wraps `build`, `test` (>5 files), `test:full`, and `check:*` with `/tmp/action-game-heavy.lock` (PID-alive + stale timeout) so only **one** heavy job runs across all terminals, agents, and worktrees at a time (small 1–4 file targeted test runs skip the lock). Auto-checks `/proc/meminfo` (`MemAvailable` < 2 GiB → throttles to `maxWorkers: 1`) and runs under `nice -n 10` on Linux.
- **Sequential chaining & zero zombie servers:** `check:fast` / `check:full` chain steps strictly with `&&` (never concurrently). Agents always invoke `npm run ...` scripts and shut down dev/preview servers and headless browsers immediately after checking.

---

## 9. Day-1 Extensibility Seams (Bolt-On Readiness)

Build the **~15-line TypeScript seams** on Day 1 — **not** the features themselves — so high-probability future bolt-ons drop in without refactoring core combat:

1. **Additional Weapons & Mid-Stage Quick-Swap:** Loadout is array-backed (`{ fists: WeaponId[], blade: WeaponId[], gun: WeaponId[], active: { fists: 0, blade: 0, gun: 0 } }`, length 1 initially) over a data-driven `WEAPONS` registry. Combat reads `getActiveWeapon(player, slot)`, never `if (weapon === 'dagger')`.
2. **Skill Tree / RPG-Lite / Move Unlocks:** Introduce a single pure-sim `resolvePlayerBuild(baseStats, loadout, skills, modifiers)` producing `player.stats` (tunables like parry window, gun heat cap, overdrive rate) and `player.abilities: ReadonlySet<AbilityId>` (e.g. double-dodge, extra air combo, Flash-Swap shockwave). Combat systems read `player.stats` and `player.abilities`, never raw save/progression files.
3. **Challenges & Meta Progression (`src/meta/`):** Decoupled from `src/sim/`. Tracks permanent unlocks, currencies, challenge definitions (e.g., *"Parry 10 attacks in one room"*, *"Clear Stage 2 at OVERPRINT"*), and versioned `ProfileSave` by subscribing to typed `SimEvent`s and end-of-run `RunSummary` records.
4. **Cosmetics, Skins & Ink Palettes:** 100% outside `src/sim/`. A render-side `CosmeticLoadout` (`outfitId`, `inkPaletteId`, `trailStyleId`, `weaponSkins`) feeds `assets.ts` and the toon/trail shaders.
5. **Additional Modes (Boss Rush, Endless Tower, Speedrun Ghosts, Modifiers/Mutations):** `StageDef`, `RoomDef`, and `WaveDef` are 100% JSON-serializable plain data passed into `createGame({ stage, loadout, skills, modifiers })`. Fixed 60 Hz tick + seeded RNG + clean `ActionInput` struct enables input-recorded ghosts/replays and headless combat bots automatically.
6. **Co-op / Clones:** `sim.players: PlayerState[]` (length 1 initially) + `step(dt, inputsByPlayer)` + target selection in `AttackTokenDirector` — keeps 2p co-op or a *Shadow-Clone* ability cheap to add later.
7. **Interactive Arena Props & Custom Arenas:** JSON-serializable `RoomDef.props[]` backed by a `PROP_TYPES` registry (barrels, crates, railings, weapon pickups) and a decoupled `CameraController` with pluggable modes (`combat`, `bossIntro`, `finisher`, `freePhoto`).
8. **Event-Driven Audio & VFX:** Studio/Lyria stems, boss voice lines, and comic `BREAK!`/`CLANG!` bursts subscribe strictly to typed `SimEvent`s — zero audio calls inside `src/sim/`.

---

## 10. Phased Checklist (Anti-Balloon Plan)

- [x] **Phase 0 — Skeleton & Guardrails:** Strict TS + Vite + Vitest + Biome + GitHub Actions `checks.yml` + pure `src/sim/` import-purity test + URL debug hooks (`?room=`, `?debug`, `?fps`, `?mute`) + `AGENTS.md` (≤100 lines) with `CLAUDE.md`/`GEMINI.md` `@AGENTS.md` shims.
- [ ] **Phase 1 — The Dojo & Starter Trio (Feel Gate):** Bare Fists + Katana + Dual Pistols, 1 Dummy + 1 Grunt, Option A 3-button controls, smart gun auto-targeting, stylized blockout rigs, dual-mode soft/hard camera, hitstop, parry, launch/juggle, Flash-Swap. **Hard gate:** *Do not start Phase 2 until this single room feels 10/10 to play for 10 minutes straight.*
  - [x] **1A** — Movement, camera and foundational combat.
  - [x] **1B** — Starter trio, aerial combat and defense.
  - [ ] **1C** — Free-flowing combos. Try punch ×2 → slash ×2 → pistol ×3 → punch → launcher → air slash → slam on the Dummy without memorizing timing.
  - [ ] **1D** — Impact, contextual knockouts and cinematic feedback.
  - [ ] **1E** — Enhanced Flash-Swaps and advanced techniques.
  - [ ] **1F** — Balance and ten-minute Dojo feel evaluation before Phase 2.
- [ ] **Phase 2 — The Crowd, Flow & Pinball:** All 6 enemy archetypes, Arkham Attack-Token Director, kinematic Crowd Pinball (enemy-bowling, wall-bounce, ring-out), 4-Tier Ink/Flow Escalation (`COLD → OVERPRINT`), Overdrive Finishers, adaptive music layering, toon/ink-outline shader pass.
- [ ] **Phase 3 — The 3×3 Armory & Blender Hero Pass:** Remaining 6 weapons as data modules, loadout screen, swap in Blender `.glb` protagonist, weapons, and enemy gear.
- [ ] **Phase 4 — The 4 Raid Stages & 4 Custom Bosses:** Build Stages 1–4 one at a time (each 3–4 rooms + custom boss + hero Blender props), plus Endless Tower mode.
- [ ] **Phase 5 — Polish & Ship:** Title/scorecard/menus, Dojo onboarding, full gamepad + KBM tuning, audio/VFX pass, Go desktop launcher + GitHub Pages release.

---

## 11. Open Decisions to Lock In Next

- [ ] **Final Title & Protagonist Name:** Keep ***OVERPRINT*** or brainstorm alternatives? Name and backstory hook for the protagonist.
- [x] **Lead Control Scheme:** Keyboard + mouse first, with gamepad support from Day 1.
- [ ] **Mid-Stage Quick-Swap:** Confirm later during Phase 3 playtesting whether 3-slot pre-stage loadout stays strict or gains a quick-swap bench/cycle.
