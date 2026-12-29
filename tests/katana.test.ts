import { expect, test } from "vitest";
import type { CombatEvent, Impact } from "../src/sim/combat";
import { createGame, HZ } from "../src/sim/game";
import { gameConfig } from "../src/sim/gameConfig";
import { type ActionInput, neutral } from "../src/sim/input";
import { bareFists } from "../src/sim/weapons/bareFists";
import { katana } from "../src/sim/weapons/katana";

type Swing = Extract<CombatEvent, { type: "swing" }>;

const tapBlade: ActionInput = { ...neutral, pressed: ["blade"] };
const holdBlade: ActionInput = { ...neutral, held: ["blade"] };
const pressHoldBlade: ActionInput = { ...neutral, pressed: ["blade"], held: ["blade"] };
const tapFists: ActionInput = { ...neutral, pressed: ["fists"] };
const holdFists: ActionInput = { ...neutral, held: ["fists"] };
const pressHoldFists: ActionInput = { ...neutral, pressed: ["fists"], held: ["fists"] };
const tapJump: ActionInput = { ...neutral, pressed: ["jump"] };
const tapDodge: ActionInput = { ...neutral, pressed: ["dodge"] };
const tapParry: ActionInput = { ...neutral, pressed: ["parry"] };

function setup(options: Parameters<typeof createGame>[0] = {}) {
  const hits: Impact[] = [];
  const swings: Swing[] = [];
  const steps: Extract<CombatEvent, { type: "enemyStep" }>[] = [];
  const bounces: Extract<CombatEvent, { type: "bounce" }>[] = [];
  const game = createGame(options, (event) => {
    if (event.type === "impact") hits.push(event);
    if (event.type === "swing") swings.push(event);
    if (event.type === "enemyStep") steps.push(event);
    if (event.type === "bounce") bounces.push(event);
  });
  const player = game.state.players[0];
  if (!player) throw new Error("Missing player");
  function advance(n: number, input: ActionInput = neutral) {
    for (let i = 0; i < n; i++) game.step([input]);
  }
  return { game, player, hits, swings, steps, bounces, advance };
}

test("3-hit Katana wide sweep chains Draw Cut -> Cross Cut -> Iai Sweep and cleaves both dummies", () => {
  const { game, player, hits, swings, advance } = setup({ extra: true });
  const dummy = game.state.dummy;
  const extra = game.state.extra;
  if (!extra) throw new Error("Missing extra dummy");
  // Place both dummies within wide arc cleave reach ahead of the player.
  dummy.x = -0.35;
  dummy.z = 0;
  extra.x = 0.55;
  extra.z = 0.1;
  player.motion.x = 0;
  player.motion.z = 1.6;

  // Hit 1: Draw Cut (startup 7, stop 2)
  game.step([tapBlade]);
  advance(6);
  expect(hits.filter((h) => h.move === "Draw Cut")).toHaveLength(2);
  expect(dummy.hits).toBe(1);
  expect(extra.hits).toBe(1);
  expect(swings[0]).toMatchObject({ slot: "blade", move: "Draw Cut", heavy: false, air: false });
  expect(hits[0]).toMatchObject({ slot: "blade", move: "Draw Cut", reaction: "stagger" });

  // Buffer Hit 2 during hitstop -> Cross Cut (startup 7, stop 2)
  game.step([tapBlade]);
  advance(13);
  expect(hits.filter((h) => h.move === "Cross Cut")).toHaveLength(2);
  expect(dummy.hits).toBe(2);
  expect(extra.hits).toBe(2);

  // Move extra behind the player to verify Hit 3 (Iai Sweep) is a full 360-degree cleave.
  extra.x = player.motion.x;
  extra.z = player.motion.z + 2.2;
  // Buffer Hit 3 during hitstop -> Iai Sweep (startup 9, stop 5)
  game.step([tapBlade]);
  advance(16);
  expect(hits.filter((h) => h.move === "Iai Sweep")).toHaveLength(2);
  expect(dummy.hits).toBe(3);
  expect(extra.hits).toBe(3);
  expect(swings.map((s) => s.move)).toEqual(["Draw Cut", "Cross Cut", "Iai Sweep"]);
  expect(swings.every((s) => s.slot === "blade" && !s.air)).toBe(true);
});

test("Katana has shorter lunge, wider mid-range reach, and forward slash glide vs Bare Fists", () => {
  const { game, player, hits, advance } = setup();
  // At 5m, Bare Fists lunges and hits (range 6), while Katana does NOT magnet-lunge (range 3.8).
  player.motion.z = 5;
  game.step([{ ...tapBlade, z: -1 }]);
  advance(6);
  expect(hits).toHaveLength(0);
  // Untargeted Draw Cut still glides forward by its stepForward (0.55m).
  expect(player.motion.z).toBeCloseTo(5 - (katana.chain[0].stepForward ?? 0.24), 2);

  // At 3.5m, Katana acquires and stops at blade-length standOff (1.85m), still connecting with 2.85m reach.
  advance(15);
  player.motion.z = 3.5;
  game.step([{ ...tapBlade, z: -1 }]);
  advance(6);
  expect(hits).toHaveLength(1);
  expect(hits[0]).toMatchObject({ slot: "blade", move: "Draw Cut" });
  expect(player.motion.z).toBeCloseTo(katana.standOff, 2);
});

test("switching between Fists and Katana resets chain index cleanly", () => {
  const { game, hits, advance } = setup();
  // Jab (fists[0]) -> link into blade -> Draw Cut (katana[0])
  game.step([tapFists]);
  advance(5);
  expect(hits.at(-1)).toMatchObject({ slot: "fists", move: "Jab" });

  game.step([tapBlade]);
  advance(13);
  expect(hits.at(-1)).toMatchObject({ slot: "blade", move: "Draw Cut" });

  // Link back into fists -> Jab (fists[0])
  game.step([tapFists]);
  advance(12);
  expect(hits.at(-1)).toMatchObject({ slot: "fists", move: "Jab" });
});

test("clicking Blade after mashing Fists supersedes the older Fists buffer and cancels whiff recovery", () => {
  const { game, player, hits, swings, advance } = setup();
  // Land a Jab (startup 6, stop 4), mash Fists during hitstop, then press Blade 1 tick later.
  game.step([tapFists]);
  advance(5);
  expect(hits.at(-1)).toMatchObject({ slot: "fists", move: "Jab" });
  expect(game.state.hitstop).toBe(4);

  game.step([tapFists]); // older mashed punch press in hitstop
  game.step([tapBlade]); // newer intentional sword press in hitstop
  advance(10); // exit remaining hitstop + Draw Cut startup (7)
  expect(hits.at(-1)).toMatchObject({ slot: "blade", move: "Draw Cut" });
  expect(swings.map((s) => s.move)).toEqual(["Jab", "Draw Cut"]);
  // Stale Fists press must have been cleared so no ghost punch fires afterward.
  advance(18);
  expect(swings.map((s) => s.move)).toEqual(["Jab", "Draw Cut"]);

  // Whiff a punch out of range, then click Blade during whiff recovery -> switches instead of dropping.
  player.motion.z = 8;
  game.step([tapFists]);
  advance(6); // Jab finishes startup and enters whiff recovery
  expect(player.combat.phase).toBe("recovery");
  expect(player.combat.hit).toBe(false);
  game.step([tapBlade]);
  advance(10);
  expect(swings.at(-1)).toMatchObject({ slot: "blade", move: "Draw Cut" });
});

test("Hold-to-Launch: releasing before/at active frame keeps player grounded while target launches", () => {
  const { game, player, hits, advance } = setup();
  // Hold through commitment (8 ticks), then release before active frame (13).
  game.step([pressHoldBlade]);
  advance(7, holdBlade);
  expect(player.combat.heavy).toBe(true);
  advance(5, neutral);
  expect(hits[0]).toMatchObject({
    slot: "blade",
    move: "Rising Cut",
    heavy: true,
    reaction: "launch",
  });
  expect(player.combat.phase).toBe("recovery");
  expect(player.motion.y).toBe(0);
  expect(player.motion.vy).toBe(0);
  expect(game.state.dummy.vy).toBeCloseTo(katana.heavy.liftVy);

  // Instant jump-cancel works on the first playable tick after launch hitstop.
  advance(katana.heavy.stop);
  game.step([tapJump]);
  expect(player.motion.vy).toBe(gameConfig.vertical.jumpVy);
  expect(player.combat.phase).toBe("idle");
});

test("Hold-to-Launch: keeping Blade held through active frame triggers Rising Pursuit", () => {
  const { game, player, hits, advance } = setup();
  game.step([pressHoldBlade]);
  advance(12, holdBlade);
  expect(hits[0]).toMatchObject({
    slot: "blade",
    move: "Rising Cut",
    heavy: true,
    reaction: "launch",
  });
  expect(player.combat.phase).toBe("recovery");
  expect(player.motion.vy).toBeCloseTo(katana.pursueVy);
  expect(game.state.dummy.vy).toBeCloseTo(katana.heavy.liftVy);

  // Advance past 5-tick hitstop + 4 ticks of flight: both rise together.
  advance(9, holdBlade);
  expect(player.motion.y).toBeGreaterThan(0.5);
  expect(game.state.dummy.y).toBeGreaterThan(0.5);
  // Still holding the original press does not auto-fire an air slash.
  expect(hits).toHaveLength(1);
});

test("holding Blade during hitstop carries pre-hold charge into Rising Cut mid-combo", () => {
  const { game, player, hits, advance } = setup();
  // Land a Jab (startup 6, hitstop 4).
  game.step([tapFists]);
  advance(5);
  expect(hits[0]).toMatchObject({ slot: "fists", move: "Jab" });
  expect(game.state.hitstop).toBe(4);

  // Press & hold Blade at start of Jab hitstop: 4 ticks of pre-hold carry into Rising Cut.
  game.step([pressHoldBlade]);
  advance(3, holdBlade); // remaining 3 ticks of hitstop -> 4 ticks held before begin()
  advance(4, holdBlade); // begin() + 4 ticks = 8 ticks total hold -> Rising Cut commits!
  expect(player.combat.heavy).toBe(true);
  expect(player.combat.holdBonus).toBe(4);
  advance(5, holdBlade); // active at frame 9 (9 + 4 === 13) with Rising Pursuit!
  expect(hits.at(-1)).toMatchObject({
    slot: "blade",
    move: "Rising Cut",
    heavy: true,
    reaction: "launch",
  });
  expect(player.motion.vy).toBeCloseTo(katana.pursueVy);
});

test("3-hit Air Rave chains with hover gravity, juggles Hits 1-2, knocks down Hit 3, and caps at 6 hits", () => {
  const { game, player, hits, swings, advance } = setup();
  const dummy = game.state.dummy;
  // Launch + Rising Pursuit
  game.step([pressHoldBlade]);
  advance(12, holdBlade);
  advance(7, neutral); // exit 5-tick hitstop + 2 ticks airborne
  expect(player.motion.y).toBeGreaterThan(0);
  expect(dummy.y).toBeGreaterThan(0);

  // Air Slash I (startup 6, stop 2)
  game.step([tapBlade]);
  expect(player.combat.air).toBe(true);
  expect(player.combat.airHangTicks).toBe(katana.airChain[0].playerHangTicks);
  const vyAfterBegin = player.motion.vy;
  advance(1);
  // Hover gravity (airHangGravity) applies instead of full gravity.
  expect(player.motion.vy).toBeCloseTo(vyAfterBegin - gameConfig.vertical.airHangGravity / HZ);
  advance(4);
  expect(hits.at(-1)).toMatchObject({
    slot: "blade",
    move: "Air Slash I",
    reaction: "juggle",
  });
  expect(swings.at(-1)).toMatchObject({ slot: "blade", move: "Air Slash I", air: true });
  expect(dummy.y).toBeGreaterThan(0);
  expect(dummy.juggleCount).toBe(1);

  // Air Slash II (startup 6, stop 3)
  game.step([tapBlade]);
  advance(12);
  expect(hits.at(-1)).toMatchObject({
    slot: "blade",
    move: "Air Slash II",
    reaction: "juggle",
  });
  expect(dummy.y).toBeGreaterThan(0);
  expect(dummy.juggleCount).toBe(2);

  // Air Finisher (startup 8, stop 5)
  game.step([tapBlade]);
  advance(14);
  expect(hits.at(-1)).toMatchObject({
    slot: "blade",
    move: "Air Finisher",
    reaction: "knockdown",
  });
  expect(dummy.slammed).toBe(true);
  expect(player.combat.airHits).toBe(3);

  // Reaching maxAirHits (6) blocks further air light swings and cancels brief press-and-release cleanly.
  player.combat.airHits = 6;
  const swingsBefore = swings.length;
  advance(10); // exit hitstop & recovery while still airborne
  player.motion.y = 3;
  player.motion.vy = 2;
  game.step([tapBlade]);
  advance(8);
  expect(swings).toHaveLength(swingsBefore);

  game.step([pressHoldBlade]);
  advance(2, neutral);
  expect(player.combat.phase).toBe("idle");
  expect(swings).toHaveLength(swingsBefore);
});

test("extraAirCombo ability permits 9 connected air hits before capping", () => {
  const { game, player, hits, advance } = setup({ skills: ["extraAirCombo"] });
  const dummy = game.state.dummy;
  game.step([tapJump]);
  advance(2);
  player.motion.y = 4.5;
  dummy.y = 4.5;
  dummy.vy = 2;

  for (let chain = 0; chain < 3; chain++) {
    for (let hitIdx = 0; hitIdx < 3; hitIdx++) {
      player.motion.y = Math.max(player.motion.y, 4);
      dummy.x = player.motion.x;
      dummy.z = player.motion.z - 1.4;
      dummy.y = player.motion.y;
      dummy.vy = Math.max(dummy.vy, 1);
      game.step([tapBlade]);
      advance(18);
    }
  }
  expect(hits).toHaveLength(9);
  expect(player.combat.airHits).toBe(9);

  // 10th air tap is blocked even with extraAirCombo.
  player.motion.y = 4;
  dummy.y = 4;
  game.step([tapBlade]);
  advance(12);
  expect(hits).toHaveLength(9);
});

test("Helm-Breaker commits at airHold (11), plunges, hits 360-degree radial targets, breaks guard, and recovers", () => {
  const { game, player, hits, swings, advance } = setup({ extra: true });
  const dummy = game.state.dummy;
  const extra = game.state.extra;
  if (!extra) throw new Error("Missing extra dummy");
  // Place dummy in front and extra BEHIND player, both within shockwaveRadius (3.0 m).
  player.motion.x = 0;
  player.motion.z = 0;
  player.motion.y = 3.0;
  player.motion.vy = 1.0;
  dummy.x = 0;
  dummy.z = -1.6;
  extra.x = 0;
  extra.z = 1.8;

  // Hold Blade in mid-air: commits at airHold (11), enters plunge at startup (14).
  game.step([pressHoldBlade]);
  advance(9, holdBlade);
  expect(player.combat.heavy).toBe(false);
  advance(1, holdBlade);
  expect(player.combat.heavy).toBe(true);
  advance(3, holdBlade);
  expect(player.combat.phase).toBe("plunge");
  expect(player.combat.plunge).toBe(true);
  expect(player.motion.vy).toBe(-katana.airHeavy.plungeSpeed);
  expect(swings.at(-1)).toMatchObject({
    slot: "blade",
    move: "Helm-Breaker",
    heavy: true,
    air: true,
  });

  // Step until player lands and triggers radial floor shockwave.
  for (let i = 0; i < 30 && player.combat.phase === "plunge"; i++) advance(1);
  expect(player.motion.y).toBe(0);
  expect(player.combat.plunge).toBe(false);
  expect(player.combat.phase).toBe("recovery");
  expect(player.combat.frame).toBe(0);
  expect(game.state.hitstop).toBe(katana.airHeavy.stop);
  expect(hits).toHaveLength(2);
  expect(
    hits.every((h) => h.move === "Helm-Breaker" && h.reaction === "slam" && h.brokeGuard),
  ).toBe(true);
  expect(dummy.guardDown).toBe(gameConfig.combat.guardTicks);
  expect(extra.guardDown).toBe(gameConfig.combat.guardTicks);

  // Landing recovery finishes after hitstop (8) + landingRecovery (15) ticks.
  advance(katana.airHeavy.stop + katana.airHeavy.landingRecovery - 1);
  expect(player.combat.phase).toBe("recovery");
  advance(1);
  expect(player.combat.phase).toBe("idle");
  expect(player.combat.air).toBe(false);
});

test("Helm-Breaker drags an airborne Grunt down and slams it on impact, and works after air budget is spent", () => {
  const { game, player, hits, advance } = setup({ opponent: "grunt" });
  const grunt = game.state.grunt;
  if (!grunt) throw new Error("Missing grunt");
  player.motion.x = 0;
  player.motion.z = 1.4;
  player.motion.y = 3.2;
  player.motion.vy = 1.0;
  player.combat.airHits = 6;
  grunt.x = 0;
  grunt.z = 0;
  grunt.y = 3.0;
  grunt.vy = 2.0;
  grunt.phase = "launched";
  const hpBefore = grunt.hp;

  // Holding Blade still allows Helm-Breaker even when airHits >= maxAirHits.
  game.step([pressHoldBlade]);
  advance(13, holdBlade);
  expect(player.combat.phase).toBe("plunge");

  // Next tick drags Grunt downward at least at plunge speed (plus gravity tick).
  advance(1);
  expect(grunt.vy).toBeLessThanOrEqual(-katana.airHeavy.plungeSpeed);
  expect(grunt.slammed).toBe(true);

  for (let i = 0; i < 30 && player.combat.phase === "plunge"; i++) advance(1);
  expect(hits).toHaveLength(1);
  expect(hits[0]).toMatchObject({ move: "Helm-Breaker", reaction: "slam" });
  expect(grunt.hp).toBe(hpBefore - katana.airHeavy.damage);
  expect(grunt.phase).toBe("down");
  expect(player.combat.airHits).toBe(0);
});

test("manual jump launches, blocks empty-air double-jump, cancels ground recovery, and scales air movement", () => {
  const { game, player, advance } = setup();
  // Jump from idle (2.8m away from dummy — outside Enemy Step range)
  game.step([tapJump]);
  expect(player.motion.vy).toBe(gameConfig.vertical.jumpVy);
  advance(2);
  expect(player.motion.y).toBeGreaterThan(0);

  // Double-jump in empty air is ignored
  const vyMidAir = player.motion.vy;
  game.step([tapJump]);
  expect(player.motion.vy).toBeLessThan(vyMidAir);

  // Airborne movement scales by airControl and does not advance ground stride distance
  const distBefore = player.motion.distance;
  game.step([{ ...neutral, x: 1 }]);
  expect(player.motion.vx).toBeCloseTo(
    (gameConfig.movement.acceleration * gameConfig.vertical.airControl) / HZ,
  );
  expect(player.motion.distance).toBe(distBefore);

  // Land cleanly
  for (let i = 0; i < 90 && player.motion.y > 0; i++) advance(1);
  expect(player.motion.y).toBe(0);

  // Ground recovery jump-cancel (frame >= 3)
  game.step([tapFists]);
  advance(5); // hit on tick 6 -> hitstop 4
  advance(6); // exit 4-tick hitstop + 2 ticks of recovery
  expect(player.combat.phase).toBe("recovery");
  game.step([tapJump]); // frame becomes 3 -> jump cancels recovery!
  expect(player.motion.vy).toBe(gameConfig.vertical.jumpVy);
  expect(player.combat.phase).toBe("idle");
});

test("air-dodge hovers, respects doubleDodge cap, resets on landing, and blocks mid-air parry", () => {
  // Single air-dodge without doubleDodge
  const single = setup();
  single.game.step([tapJump]);
  single.advance(4);
  expect(single.player.motion.y).toBeGreaterThan(0);

  // Parry does not trigger in mid-air
  single.game.step([tapParry]);
  expect(single.player.defense.action).toBe("ready");

  // First air-dodge succeeds and hovers
  single.game.step([tapDodge]);
  expect(single.player.defense.action).toBe("dodge");
  expect(single.player.combat.airDodges).toBe(1);
  const yStart = single.player.motion.y;
  single.advance(gameConfig.vertical.airDodgeHoverTicks);
  expect(single.player.motion.y).toBeCloseTo(yStart);

  // Finish dodge while still high in the air; 2nd air-dodge is blocked
  single.player.motion.y = 4;
  single.advance(10);
  expect(single.player.defense.action).toBe("ready");
  single.game.step([tapDodge]);
  expect(single.player.defense.action).toBe("ready");
  expect(single.player.combat.airDodges).toBe(1);

  // Landing resets airDodges
  for (let i = 0; i < 90 && single.player.motion.y > 0; i++) single.advance(1);
  expect(single.player.motion.y).toBe(0);
  expect(single.player.combat.airDodges).toBe(0);

  // With doubleDodge ability, 2 air-dodges are allowed before capping
  const dbl = setup({ skills: ["doubleDodge"] });
  dbl.game.step([tapJump]);
  dbl.advance(3);
  dbl.player.motion.y = 6;
  dbl.game.step([tapDodge]);
  expect(dbl.player.combat.airDodges).toBe(1);
  dbl.advance(18);
  dbl.player.motion.y = 5;
  dbl.game.step([tapDodge]);
  expect(dbl.player.defense.action).toBe("dodge");
  expect(dbl.player.combat.airDodges).toBe(2);
  dbl.advance(18);
  dbl.player.motion.y = 4;
  dbl.game.step([tapDodge]);
  expect(dbl.player.defense.action).toBe("ready");
});

test("reset and snapshot restore cleanly from mid-Air Rave and mid-Helm-Breaker plunge", () => {
  const { game, player, advance } = setup();
  const initial = game.snapshot();

  // Mid-Air Rave state
  game.step([pressHoldBlade]);
  advance(12, holdBlade);
  advance(7);
  game.step([tapBlade]);
  advance(3);
  expect(player.combat.air).toBe(true);
  expect(player.combat.phase).toBe("startup");
  const midAirSnap = game.snapshot();
  expect(midAirSnap.players[0]?.combat.air).toBe(true);
  game.reset();
  expect(game.snapshot()).toEqual(initial);

  // Mid-Helm-Breaker plunge state
  game.step([tapJump]);
  advance(5);
  game.step([pressHoldBlade]);
  advance(13, holdBlade);
  expect(game.state.players[0]?.combat.phase).toBe("plunge");
  expect(game.state.players[0]?.combat.plunge).toBe(true);
  const plungeSnap = game.snapshot();
  expect(plungeSnap.players[0]?.combat.phase).toBe("plunge");
  game.reset();
  expect(game.snapshot()).toEqual(initial);
});

test("whiffing in empty air cannot loop infinitely (Blade or Fists) and Helm-Breaker cannot OTG downed Grunts", () => {
  const air = setup();
  air.player.motion.z = 8; // far from dummy so swings whiff
  air.game.step([tapJump]);
  air.advance(4);
  air.game.step([tapBlade]);
  air.advance(18);
  expect(air.player.combat.airWhiffs).toBe(1);
  const swingsAfterWhiff = air.swings.length;
  air.player.motion.y = 3;
  air.game.step([tapBlade]);
  air.advance(10);
  air.game.step([tapFists]);
  air.advance(10);
  expect(air.swings).toHaveLength(swingsAfterWhiff);

  // Already-downed Grunt (not dragged by plunge) cannot be hit again by Helm-Breaker shockwave.
  const otg = setup({ opponent: "grunt" });
  const grunt = otg.game.state.grunt;
  if (!grunt) throw new Error("Missing grunt");
  grunt.x = 0;
  grunt.z = 0;
  grunt.phase = "down";
  grunt.timer = grunt.duration = 43;
  const hpDown = grunt.hp;
  otg.player.motion.x = 0;
  otg.player.motion.z = 1.2;
  otg.player.motion.y = 2.8;
  otg.player.motion.vy = 1;
  otg.game.step([pressHoldBlade]);
  otg.advance(13, holdBlade);
  expect(otg.player.combat.phase).toBe("plunge");
  for (let i = 0; i < 30 && otg.player.combat.phase === "plunge"; i++) otg.advance(1);
  expect(otg.hits).toHaveLength(0);
  expect(grunt.hp).toBe(hpDown);
});

test("Spider-Man ground-to-air Auto-Zip chases a grounded launch and weaves Air Fists <-> Air Katana", () => {
  const { game, player, hits, advance } = setup();
  // Grounded Rising Cut: hold 8 ticks, release before active frame 13.
  game.step([pressHoldBlade]);
  advance(7, holdBlade);
  advance(5, neutral);
  expect(hits[0]).toMatchObject({ move: "Rising Cut", reaction: "launch" });
  expect(player.motion.y).toBe(0);

  // Exit hitstop + 2 ticks so dummy rises cleanly; tap LMB on ground -> Auto-Zip up into Air Jab!
  advance(katana.heavy.stop + 2);
  expect(game.state.dummy.y).toBeGreaterThan(0.2);
  game.step([tapFists]);
  expect(player.combat.air).toBe(true);
  advance(4);
  expect(hits.at(-1)).toMatchObject({ slot: "fists", move: "Air Jab", reaction: "juggle" });
  expect(player.motion.y).toBeGreaterThan(0.5);

  // Chain Air Knee (fists) -> switch mid-air into Air Slash I -> Air Slash II (katana)!
  game.step([tapFists]);
  advance(10);
  expect(hits.at(-1)).toMatchObject({ slot: "fists", move: "Air Knee", reaction: "juggle" });

  game.step([tapBlade]);
  advance(11);
  expect(hits.at(-1)).toMatchObject({ slot: "blade", move: "Air Slash I", reaction: "juggle" });

  game.step([tapBlade]);
  advance(12);
  expect(hits.at(-1)).toMatchObject({ slot: "blade", move: "Air Slash II", reaction: "juggle" });
  expect(player.combat.airHits).toBe(4);
});

test("DMC Enemy Step kicks off an airborne target, cancels recovery, and resets air budget + air-dodge", () => {
  const { game, player, hits, steps, advance } = setup();
  const dummy = game.state.dummy;
  // Launch & pursue
  game.step([pressHoldBlade]);
  advance(12, holdBlade);
  advance(7, neutral);

  // Spend air-dodge and push airHits to the cap (6) while right beside the airborne dummy.
  player.combat.airHits = 6;
  player.combat.airDodges = 1;
  player.motion.y = 2.4;
  dummy.y = 2.4;
  dummy.x = player.motion.x;
  dummy.z = player.motion.z - 1.2;

  // Press Space near target -> Enemy Step!
  game.step([tapJump]);
  expect(steps).toHaveLength(1);
  expect(player.motion.vy).toBeCloseTo(gameConfig.vertical.enemyStepVy);
  expect(player.combat.airHits).toBe(0);
  expect(player.combat.airWhiffs).toBe(0);
  expect(player.combat.airDodges).toBe(0);
  expect(player.combat.stepTicks).toBe(12);

  // Can immediately follow up with an Air Jab after the reset!
  game.step([tapFists]);
  advance(5);
  expect(hits.at(-1)).toMatchObject({ slot: "fists", move: "Air Jab" });
});

test("Meteor Drop triggers a 1-per-combo Floor Bounce and cannot bounce-loop infinitely", () => {
  const { game, player, hits, bounces, advance } = setup({ opponent: "grunt" });
  const grunt = game.state.grunt;
  if (!grunt) throw new Error("Missing grunt");
  player.motion.x = 0;
  player.motion.z = 1.1;
  player.motion.y = 2.8;
  player.motion.vy = 1;
  grunt.x = 0;
  grunt.z = 0;
  grunt.y = 2.6;
  grunt.vy = 1;
  grunt.phase = "launched";

  // First Meteor Drop (Hold LMB: airHold 11, startup 13) -> bounces Grunt back into launched!
  game.step([pressHoldFists]);
  advance(12, holdFists);
  expect(player.combat.phase).toBe("plunge");
  for (let i = 0; i < 30 && player.combat.phase === "plunge"; i++) advance(1);
  expect(hits.at(-1)).toMatchObject({
    slot: "fists",
    move: "Meteor Drop",
    reaction: "slam",
    bounced: true,
  });
  expect(bounces).toHaveLength(1);
  expect(grunt.bounced).toBe(true);
  expect(grunt.vy).toBeCloseTo(gameConfig.vertical.bounceVy);
  expect(grunt.phase).toBe("launched");

  // Exit hitstop & landing recovery while Grunt is still airborne from the bounce.
  advance(bareFists.airHeavy.stop + bareFists.airHeavy.landingRecovery);
  expect(grunt.y).toBeGreaterThan(0.5);
  expect(grunt.bounced).toBe(true);

  // Second Meteor Drop before Grunt settles must NOT bounce a second time -> slams Grunt down!
  player.motion.y = grunt.y + 0.3;
  player.motion.z = grunt.z + 1.0;
  game.step([pressHoldFists]);
  advance(12, holdFists);
  expect(player.combat.phase).toBe("plunge");
  for (let i = 0; i < 30 && player.combat.phase === "plunge"; i++) advance(1);
  expect(bounces).toHaveLength(1);
  expect(hits.at(-1)).toMatchObject({ move: "Meteor Drop", bounced: false });
  expect(grunt.phase).toBe("down");
  expect(grunt.bounced).toBe(false);
});

test("events carry semantic feel and trail tags for fists and katana", () => {
  const { game, hits, swings, advance } = setup();
  game.step([tapFists]);
  advance(5);
  expect(swings.at(-1)).toMatchObject({ slot: "fists", feel: "blunt", move: "Jab" });
  expect(swings.at(-1)?.trail).toBeUndefined();
  expect(hits.at(-1)).toMatchObject({ slot: "fists", feel: "blunt", move: "Jab" });

  game.step([tapBlade]);
  advance(13);
  expect(swings.at(-1)).toMatchObject({
    slot: "blade",
    feel: "blade",
    trail: "slash",
    move: "Draw Cut",
  });
  expect(hits.at(-1)).toMatchObject({ slot: "blade", feel: "blade", move: "Draw Cut" });

  // Heavy launch carries blade feel and launch trail.
  advance(20);
  game.step([pressHoldBlade]);
  for (let i = 0; i < 16; i++) game.step([holdBlade]);
  expect(swings.at(-1)).toMatchObject({
    slot: "blade",
    feel: "blade",
    trail: "launch",
    move: "Rising Cut",
  });
  expect(hits.at(-1)).toMatchObject({
    slot: "blade",
    feel: "blade",
    reaction: "launch",
    move: "Rising Cut",
  });
});
