# Action Game — Concept & Scope Spec (Working Draft)

> **Working Title:** TBD (`action-game`)
> **Genre:** Third-Person Character Action (*Batman: Arkham* × *Devil May Cry*)
> **Tech Stack:** TypeScript (strict), Three.js, Vite, Vitest, Biome, Blender (`.glb` hero assets), Go desktop launcher + GitHub Pages

---

## 1. Core Fantasy & Combat Pillar

A tight, high-craft third-person character action game fusing **Arkham’s 1-vs-many rhythmic crowd flow & counters** with **Devil May Cry’s expressive offense, launches, air juggles, weapon-switch cancels, and Style Rank (`D → C → B → A → S → SS → SSS`)**.

### The Interlocking Weapon Triad
You always carry **1 Fist + 1 Blade + 1 Gun** (a 3-slot loadout). Each category has a distinct mechanical verb and consistent button mapping so switching mid-combo is the engine of flow:

- **Fists *(Flow, Counters & Crowd Control)*:** Fast magnet-lunge strikes across the arena, rhythmic Arkham parries/counters, heavy guard-breaks, and bowling-ball knockbacks / wall-bounces.
- **Blades *(Reach, Launch & Air Raves)*:** Wide crowd cleaves, upward launchers, aerial juggles, and slamming helm-breakers.
- **Guns *(Combo Glue, Interrupts & Punctuation)*:** Not a shooter — suspends juggled enemies mid-air, snap-interrupts distant enemies winding up attacks across the room without dropping your melee chain, and delivers Gun-Kata / burst finishers.

### Signature Mechanic — Flash-Swap (Switch-Cancel)
Swapping weapons during hitstop (the 50–80 ms freeze-frame on impact) triggers a special transition move:
- **Fists → Blade:** Instant upward launch slash.
- **Blade → Guns:** Acrobatic backflip + twin-shot juggle freeze.
- **Guns → Fists:** High-speed zip-punch straight into the tagged target.

---

## 2. 3×3 Weapon Roster (v1.0 Hard Cap: 9 Weapons)

3 categories × 3 distinct weapons = **27 playstyles** from 9 data-driven weapon modules (`src/sim/weapons/`). No stat reskins — each weapon changes cadence, physics, and one signature move.

| Category | Starter *(Phase 1)* | Unlockable A *(Phase 3)* | Unlockable B *(Phase 3)* |
|---|---|---|---|
| **Fists** | **Bare Fists / Wraps** — Balanced Arkham freeflow, forgiving parry, crisp knockback | **Brass Knuckles** — Slower, shatters shields/posture, heavy wall-bounce physics | **Kickboxing / Greaves** — Low crowd sweeps + vault-kicks that bounce *you* airborne |
| **Blades** | **Katana** — Clean DMC workhorse: wide cleaves, launcher, helm-breaker | **Dual Katanas** — Fast multi-hit flurries, spinning aerial juggles, rapid Style gain | **Combat Dagger** — Zero-lag precision, counter/backstab crits, **throw-and-blink** teleport |
| **Guns** | **Dual Pistols** — Snappy semi-auto, sustains air juggles, cross-room interrupts | **Dual SMGs** — Hold-to-spray crowd stall, high hit-count, 360° Gun-Kata burst | **Sawed-Off Shotgun** *(or Heavy Revolver)* — Point-blank shield breaker, crowd blast, air-recoil jump |

---

## 3. Game Structure — Tight Linear Raid Stages (Model A)

Inspired by *Sifu* and *DMC* missions (no open world, no bloated skill trees):

- **Training Dojo (Day 1):** Instant-access combat lab with dummies, enemy spawners, and live frame/style feedback.
- **4 Handcrafted Linear Raid Stages (v1.0 Cap):**
  - Each stage is ~6–10 minutes: **3–4 connected combat rooms** (short 5–10 sec atmospheric transitions between rooms) culminating in a **custom Boss**.
  - Environmental combat toys in arenas (railings, wall-bounce pillars, elevated ledges).
  - Light, punchy, diegetic story framing (brief dossier / sharp boss one-liners, zero bloated cutscenes).
  - End-of-stage **Style Scorecard** (`D → SSS`, time, longest combo, no-hit medal) unlocking the other 6 weapons through meaningful milestones rather than stat grinding.
- **Endless Tower / Arena Mode:** Reuses stage rooms and bosses for pure score-attack replayability.

---

## 4. Enemy Ecosystem (6 Archetypes + 4 Custom Bosses)

Visual telegraph rule: **Electric Cyan/Gold flash = Parryable**, **Vermilion Red flash = Unblockable (Dodge/Vault)**.

### 6 Enemy Archetypes
1. **Grunt / Enforcer** *(Flow Fuel)* — Readable melee swings; keeps combos alive, juggle fodder, meter battery.
2. **Shield Heavy** *(Fist / Shotgun Check)* — Blocks light slashes & pistol rounds; cracked by heavy Fists/Brass Knuckles, Shotgun, or vault-over.
3. **Marksman / Gunner** *(Gun / Mobility Check)* — Elevated/backline laser-sight shooter; interrupted by snap-shot, Dagger blink, or kicking a Grunt into their line of fire.
4. **Blade Duelist** *(Parry & Spacing Check)* — Fast 2–3 hit strings; blocks careless mashing, rewards rhythmic parries and Flash-Swap punishes.
5. **Juggernaut / Bruiser** *(Red-Flash Dodge Check)* — Unblockable armored charges; forces clean dodges and heavy/wall-bounce staggers.
6. **Tactician / Disruptor** *(Target-Priority Check)* — Backline support buffing poise or lobbing hazards; forces aggressive dives through the crowd.

*(All crowds are governed by an **Arkham-style Attack-Token Director** in `src/sim/` so enemies circle, flank, and take clean turns instead of attacking on the same frame.)*

### 4 Custom Bosses (Escalating Skill Exams)
1. **Stage 1 Boss — The Brawler:** Heavy strikes, shockwaves, blue-parry vs. red-dodge fundamentals.
2. **Stage 2 Boss — The Gun-Kata Specialist:** Arena verticality, pillars, acrobatic dashes, suppressive volleys.
3. **Stage 3 Boss — The Swordmaster:** Blistering multi-hit blade strings, parries careless spam, rewards air-juggle and Flash-Swap punishes.
4. **Stage 4 Boss — The Mirror / Mastermind:** Wields **Fists + Blade + Guns** across 2–3 escalating phases (*Vergil*-style finale).

---

## 5. Art Direction — Sun-Bleached Ink-Print (`#1 × #4` Hybrid)

![Concept Mockup — Sun-Bleached Ink-Print Hybrid](art-direction/concept-hybrid.jpg)

- **Environment:** Sun-drenched daylight-to-sunset architecture rendered in a **desaturated warm paper, concrete, limestone, and heavy pitch-black sumi-e ink shadow** palette (3-band toon shader + subtle halftone/paper grain).
- **Selective Combat Color:** Vivid color is reserved strictly for gameplay readability and hero identity:
  - **Vermilion / Blazing Orange:** Sword ink-brush smear arcs, protagonist accent (scarf/lining), `S–SSS` Style flares, red unblockable attacks.
  - **Electric Cyan / Gold:** Parry telegraphs, gun muzzle sparks, Flash-Swap cancel rings.
  - **Heavy Ink Black:** Crisp inverted-hull outlines + 2-frame black-and-vermilion comic impact frames on heavy finishers.
- **Dynamic Style Escalation:** Higher Style Ranks (`A → S → SSS`) warm the sky toward sunset vermilion, intensify brush trails, and layer adaptive music stems.

### Blender + Procedural Three.js Pipeline
- **Blender (via Blender MCP → `.glb`):** Protagonist rig, 9 weapons, 4 custom bosses, enemy gear/masks/shields, and 10–15 hero landmark props per stage. Keep meshes low-poly with vertex colors or small palette textures (~100–300 KB per `.glb`).
- **Procedural Three.js:** Arena floors, walls, ramps, pillars, collision volumes (fast layout iteration in code), plus all combat FX (slash ribbons, smear arcs, sparks, parry rings, laser sights).
- **Unified Shader Rule:** `src/render/assets.ts` strips incoming `.glb` materials at load time and applies the shared 3-band toon shader + ink outline pass so Blender assets and procedural geometry match seamlessly.

---

## 6. Tech Stack

- **Language & Build:** TypeScript (`strict`) + Vite.
- **3D Rendering:** Three.js (pinned version) with a shared 3-band toon shader, inverted-hull ink outlines, procedural slash ribbons/smear arcs, and lightweight post-fx (subtle paper grain, 2-frame comic impact flash).
- **Physics & Combat Sim:** **Pure custom kinematic `src/sim/` (no Rapier3D / Matter.js)** — deterministic 60 Hz capsule-vs-AABB/ramp collision, swept arc/sphere hitboxes, magnet-lunges, hitstop freeze-frames, wall-bounce vectors, and tuned juggle gravity.
- **3D Models & Animation:** Blender (via Blender MCP) → compressed `.glb` loaded via `GLTFLoader` + `THREE.AnimationMixer` (cross-faded locomotion + snappy pose-locks during hitstop). `src/render/assets.ts` auto-applies the shared toon/ink shader on load.
- **UI & HUD:** Vanilla DOM + CSS + inline SVG (zero framework re-render overhead during 60 fps combat; crisp brush-stroke `D → SSS` Style Rank stamps and loadout cards).
- **Audio:** Event-driven Web Audio API (`SimEvent`s) with layered adaptive music stems (`.mp3`/`.ogg`, never `.wav`) scaling with Style Rank (`B / A / S / SSS`) plus pitch-varied impacts, parries, and gunshots.
- **Input:** Unified KBM + Gamepad action mapper with **~120 ms input buffering** and explicit cancel windows so inputs during hitstop/recovery never feel dropped.
- **Quality & CI:** Vitest (frame-data, cancel-window, Attack-Token Director, and `src/sim/` import-purity tests), Biome (formatting + linting), and GitHub Actions `checks.yml`.
- **Distribution:** GitHub Pages + reusable Go single-binary desktop launcher (`launcher/`).

---

## 7. Phased Checklist (Anti-Balloon Plan)

- [ ] **Phase 0 — Skeleton & Guardrails:** Strict TS + Vite + Vitest + Biome + GitHub Actions `checks.yml` + pure `src/sim/` import-purity test + URL debug hooks (`?room=`, `?debug`, `?fps`, `?mute`) + `AGENTS.md` (<100 lines) with `@AGENTS.md` shims.
- [ ] **Phase 1 — The Dojo & Starter Trio (Feel Gate):** Bare Fists + Katana + Dual Pistols, 1 Dummy + 1 Grunt, stylized blockout rigs, dual-mode soft/hard camera, hitstop, parry, launch/juggle, Flash-Swap. **Hard gate:** *Do not start Phase 2 until this single room feels 10/10 to play for 10 minutes straight.*
- [ ] **Phase 2 — The Crowd & Style Loop:** All 6 enemy archetypes, Arkham Attack-Token Director, Style Rank (`D → SSS`), adaptive music layering, toon/ink-outline shader pass.
- [ ] **Phase 3 — The 3×3 Armory & Blender Hero Pass:** Remaining 6 weapons as data modules, loadout screen, swap in Blender `.glb` protagonist, weapons, and enemy gear.
- [ ] **Phase 4 — The 4 Raid Stages & 4 Custom Bosses:** Build Stages 1–4 one at a time (each 3–4 rooms + custom boss + hero Blender props), plus Endless Tower mode.
- [ ] **Phase 5 — Polish & Ship:** Title/scorecard/menus, Dojo onboarding, full gamepad + KBM tuning, audio/VFX pass, Go desktop launcher + GitHub Pages release.

### Engineering Guardrails (Lessons Carried Forward)
- **Pure `src/sim/`:** Zero `three`, `window`, or `document` imports; fixed 60 Hz deterministic tick; seeded RNG; frame-data & fairness tests.
- **No god-files:** Split any module approaching ~600–800 LOC before adding another major system.
- **Checkpoint commits:** Keep commits focused on one playable milestone or subsystem (avoid 100-file mega-commits).
- **Lean `.git`:** Compressed audio (`.mp3`/`.ogg`, no multi-MB `.wav`s); review screenshots stay in gitignored `.review/`.

---

## 8. Open Decisions to Lock In Next

- [ ] **Title, Setting & Premise:** What is the world/city, who is the protagonist, and who are the 4 bosses?
- [ ] **Weapon Swapping Rule:** Pre-stage 3-slot loadout (1 Fist + 1 Blade + 1 Gun chosen before a raid) vs. live cycling *within* each category mid-fight?
- [ ] **Lead Control Scheme:** Keyboard + Mouse first (with full Gamepad support) vs. Gamepad first (with full KBM support)?
- [ ] **Stage Themes:** Finalize the 4 distinct visual locations (e.g., *Overpass Market → Container Docks → Steel Foundry → Crimson Broadcast/Bell Tower*).
