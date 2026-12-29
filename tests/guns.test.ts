import { expect, test } from "vitest";
import type { CombatEvent, Impact } from "../src/sim/combat";
import { createGame } from "../src/sim/game";
import { gameConfig } from "../src/sim/gameConfig";
import { type ActionInput, neutral } from "../src/sim/input";
import { dualPistols } from "../src/sim/weapons/dualPistols";

type Shot = Extract<CombatEvent, { type: "shot" }>;

const tapGun: ActionInput = { ...neutral, pressed: ["gun"] };
const holdGun: ActionInput = { ...neutral, held: ["gun"] };
const pressHoldGun: ActionInput = { ...neutral, pressed: ["gun"], held: ["gun"] };
const tapFists: ActionInput = { ...neutral, pressed: ["fists"] };
const tapJump: ActionInput = { ...neutral, pressed: ["jump"] };
const pressHoldBlade: ActionInput = { ...neutral, pressed: ["blade"], held: ["blade"] };
const holdBlade: ActionInput = { ...neutral, held: ["blade"] };

function setup(options: Parameters<typeof createGame>[0] = {}) {
  const shots: Shot[] = [];
  const hits: Impact[] = [];
  const game = createGame(options, (event) => {
    if (event.type === "shot") shots.push(event);
    if (event.type === "impact") hits.push(event);
  });
  const player = game.state.players[0];
  if (!player) throw new Error("Missing player");
  function advance(ticks: number, input: ActionInput = neutral) {
    for (let i = 0; i < ticks; i++) game.step([input]);
  }
  return { game, player, shots, hits, advance };
}

test("tap gun fires auto-targeted Snap Shot, spends 1 chamber, and emits shot + impact events", () => {
  const { game, player, shots, hits, advance } = setup();
  const cap = player.stats.chamberCapacity;
  expect(player.gun.chamber).toBe(cap);

  game.step([tapGun]);
  advance(dualPistols.tap.startup);

  expect(player.gun.chamber).toBe(cap - 1);
  expect(shots).toHaveLength(1);
  expect(shots[0]).toMatchObject({ hit: true, heavy: false });
  expect(hits).toHaveLength(1);
  expect(hits[0]).toMatchObject({
    slot: "gun",
    feel: "shot",
    move: "Snap Shot",
    heavy: false,
    brokeGuard: false,
  });
  expect(game.state.dummy.hits).toBe(1);
  expect(game.state.dummy.guardDown).toBe(0);
});

test("snap-shot prioritizes and interrupts a Grunt cyan swing from across the room, leaving red rush armored", () => {
  const { game, player, shots, hits, advance } = setup({ opponent: "grunt" });
  const g = game.state.grunt;
  if (!g) throw new Error("Missing grunt");

  // Place Grunt 9m away (outside melee lunge range, inside gun range) winding up a cyan swing.
  g.x = 0;
  g.z = -9;
  player.motion.x = 0;
  player.motion.z = 0;
  g.phase = "windup";
  g.rush = false;
  g.timer = 20;
  g.duration = 39;

  game.step([tapGun]);
  advance(dualPistols.tap.startup);

  expect(g.phase).toBe("stagger");
  expect(g.timer).toBeGreaterThanOrEqual(20);
  expect(shots.at(-1)?.interrupt).toBe(true);
  expect(hits.at(-1)?.interrupt).toBe(true);

  // Now set up a vermilion rush windup: tap shot deals chip damage without breaking red armor.
  advance(20);
  g.phase = "windup";
  g.rush = true;
  g.timer = 24;
  g.duration = 49;
  const hpBefore = g.hp;

  game.step([tapGun]);
  advance(dualPistols.tap.startup);

  expect(g.hp).toBe(hpBefore - dualPistols.tap.damage);
  expect(g.phase).toBe("windup");
  expect(shots.at(-1)?.interrupt).toBeUndefined();
});

test("airborne gun shots suspend both player and launched target up to maxAirShots, resetting on landing", () => {
  const { game, player, advance } = setup();
  const dummy = game.state.dummy;

  // Launch dummy with Rising Cut and pursue upward.
  player.motion.x = dummy.x;
  player.motion.z = dummy.z + 1.8;
  game.step([pressHoldBlade]);
  for (let i = 0; i < 20; i++) game.step([holdBlade]);
  expect(dummy.y).toBeGreaterThan(0);
  expect(player.motion.y).toBeGreaterThan(0);

  // Let both begin descending slightly, then fire Snap Shot mid-air.
  advance(10);
  player.motion.vy = -2;
  dummy.vy = -1;
  game.step([tapGun]);
  advance(dualPistols.tap.startup);

  expect(player.gun.airShots).toBe(1);
  expect(player.motion.vy).toBeGreaterThan(0);
  expect(player.combat.airHangTicks).toBeGreaterThan(0);
  expect(dummy.vy).toBeGreaterThan(0);
  expect(dummy.juggleTicks).toBeGreaterThan(0);

  // Exhaust remaining air shots up to maxAirShots; subsequent air shots no longer boost vy.
  player.gun.chamber = 6;
  player.gun.airShots = dualPistols.maxAirShots;
  advance(12);
  player.motion.vy = -3;
  game.step([tapGun]);
  advance(dualPistols.tap.startup);
  expect(player.motion.vy).toBeLessThan(0);

  // Landing resets airShots back to 0.
  advance(120);
  expect(player.motion.y).toBe(0);
  expect(player.gun.airShots).toBe(0);
});

test("hold gun commits Twin Burst spending 2 chambers and splits across 2 targets when extra dummy is present", () => {
  const { game, player, shots, hits, advance } = setup({ extra: true });
  const extra = game.state.extra;
  if (!extra) throw new Error("Missing extra dummy");
  const cap = player.stats.chamberCapacity;

  game.step([pressHoldGun]);
  advance(dualPistols.hold, holdGun);

  expect(player.gun.chamber).toBe(cap - dualPistols.burst.cost);
  expect(player.gun.split).toBe(true);
  expect(shots).toHaveLength(2);
  expect(shots.every((s) => s.heavy && s.hit)).toBe(true);
  expect(hits).toHaveLength(2);
  expect(hits.every((h) => h.move === "Twin Burst" && h.heavy)).toBe(true);
  expect(game.state.dummy.hits).toBe(1);
  expect(extra.hits).toBe(1);
});

test("chamber dry-fires at 0, refills on melee hits, Enemy Step, parry/perfect dodge, and passive cooldown", () => {
  const { game, player, shots, advance } = setup({ opponent: "grunt" });
  const g = game.state.grunt;
  if (!g) throw new Error("Missing grunt");

  // Dry fire at 0 chambers emits dry shot event without damaging target.
  player.gun.chamber = 0;
  const hpBefore = g.hp;
  game.step([tapGun]);
  expect(shots.at(-1)?.dry).toBe(true);
  expect(player.gun.dryTicks).toBeGreaterThan(0);
  expect(g.hp).toBe(hpBefore);

  // Melee hit refills +meleeRefill chambers.
  player.motion.x = g.x;
  player.motion.z = g.z + 1.1;
  advance(12);
  game.step([tapFists]);
  advance(5);
  expect(player.gun.chamber).toBe(gameConfig.gun.meleeRefill);
  // Let Jab hitstop clear before testing Enemy Step.
  advance(game.state.hitstop + 2);

  // Enemy Step refills +stepRefill chambers and resets airShots.
  player.gun.airShots = 3;
  player.motion.x = g.x;
  player.motion.z = g.z + 1.0;
  player.motion.y = 0.8;
  player.motion.vy = 0;
  player.combat.phase = "idle";
  game.step([tapJump]);
  expect(player.gun.airShots).toBe(0);
  expect(player.gun.chamber).toBe(gameConfig.gun.meleeRefill + gameConfig.gun.stepRefill);

  // Perfect parry refills chamber to full.
  advance(60);
  player.defense.action = "ready";
  player.combat.phase = "idle";
  player.motion.y = 0;
  player.motion.vy = 0;
  player.gun.chamber = 1;
  g.x = 0;
  g.z = 0;
  player.motion.x = 0;
  player.motion.z = 1.2;
  g.phase = "windup";
  g.rush = false;
  g.aimX = 0;
  g.aimZ = 1;
  g.timer = 4;
  g.duration = 39;
  game.step([{ ...neutral, pressed: ["parry"] }]);
  advance(4);
  expect(player.gun.chamber).toBe(player.stats.chamberCapacity);

  // Passive cooldown refills +1 after passiveDelayTicks (once parry hitstop/slow clears).
  advance(20);
  player.gun.chamber = 0;
  player.gun.cooldown = 0;
  player.gun.phase = "idle";
  player.gun.passiveTicks = 0;
  g.phase = "recover";
  g.timer = 200;
  advance(gameConfig.gun.passiveDelayTicks);
  expect(player.gun.chamber).toBe(1);
});

test("lethal gun shot triggers kill flag, KO hitstop, and slow-mo; reset restores gun state cleanly", () => {
  const { game, player, hits, advance } = setup({ opponent: "grunt" });
  const initial = game.snapshot();
  const g = game.state.grunt;
  if (!g) throw new Error("Missing grunt");

  g.hp = 4;
  game.step([tapGun]);
  advance(dualPistols.tap.startup - 1);

  expect(g.hp).toBe(0);
  expect(g.phase).toBe("out");
  expect(player.combat.combo).toEqual(initial.players[0]?.combat.combo);
  expect(hits.at(-1)).toMatchObject({ slot: "gun", feel: "shot", kill: true });
  expect(game.state.hitstop).toBe(gameConfig.combat.killHitstop);
  expect(game.state.slow).toBe(gameConfig.combat.killSlowTicks);

  game.reset("grunt");
  expect(game.snapshot()).toEqual(initial);
  expect(game.state.players[0]?.gun.chamber).toBe(player.stats.chamberCapacity);
});

test("steady taps carry ground progression through pistols into a launch, air slash and slam", () => {
  const { game, player, hits, advance } = setup();
  const tapBlade: ActionInput = { ...neutral, pressed: ["blade"] };
  for (const input of [tapFists, tapFists, tapBlade, tapBlade, tapGun, tapGun, tapGun, tapFists]) {
    game.step([input]);
    advance(14);
  }
  expect(hits.map((h) => h.move)).toEqual([
    "Jab",
    "Cross",
    "Iai Sweep",
    "Draw Cut",
    "Snap Shot",
    "Snap Shot",
    "Snap Shot",
    "Cross",
  ]);
  expect(player.combat.combo).toMatchObject({ hits: 8, groundSteps: 5, lastSlot: "fists" });
  game.step([pressHoldBlade]);
  advance(14, holdBlade);
  game.step([tapBlade]);
  advance(14);
  game.step([pressHoldBlade]);
  advance(36, holdBlade);
  expect(hits.slice(8).map((h) => h.move)).toEqual(["Rising Cut", "Air Slash I", "Helm-Breaker"]);
  expect(player.combat.combo).toMatchObject({ hits: 11, groundSteps: 0 });
});

test("newest hitstop tap wins across guns and melee, with no delayed attack", () => {
  for (const gunLast of [true, false]) {
    const { game, hits, advance } = setup();
    game.step([tapFists]);
    advance(5);
    game.step([gunLast ? tapFists : tapGun]);
    game.step([gunLast ? tapGun : tapFists]);
    advance(30);
    expect(hits.map((h) => h.move)).toEqual(["Jab", gunLast ? "Snap Shot" : "Cross"]);
  }
});

test("dry fire neither spends nor refreshes combo progress, which expires and resets", () => {
  const { game, player, advance } = setup();
  const initial = game.snapshot();
  game.step([tapFists]);
  advance(5);
  player.gun.chamber = 0;
  game.step([tapGun]);
  advance(game.state.hitstop + 2);
  expect(player.gun.dryTicks).toBeGreaterThan(0);
  expect(player.combat.combo).toMatchObject({
    hits: 1,
    groundSteps: 1,
    remaining: gameConfig.combat.chainTicks - 2,
  });
  advance(gameConfig.combat.chainTicks);
  expect(player.combat.combo).toEqual(initial.players[0]?.combat.combo);
  game.step([tapFists]);
  advance(5);
  expect(player.combat.combo.hits).toBe(1);
  game.reset();
  expect(game.snapshot()).toEqual(initial);
});

test("backpedaling keeps a steady stride and forward facing through shots and gaps", () => {
  const { game, player, shots } = setup({ extra: true });
  const extra = game.state.extra;
  if (!extra) throw new Error("Missing extra dummy");
  extra.x = 0;
  extra.z = 10;
  const start = player.motion.z;
  for (let tick = 0; tick < 55; tick++) {
    game.step([{ ...neutral, lookYaw: 0, z: 1, pressed: tick % 16 === 0 ? ["gun"] : [] }]);
    expect(player.motion.yaw).toBeCloseTo(0);
    if (tick > 5)
      expect(player.motion.vz).toBeCloseTo(gameConfig.movement.speed * gameConfig.gun.strafeScale);
  }
  expect(player.motion.z).toBeGreaterThan(start);
  expect(shots).toHaveLength(4);
  expect(game.state.dummy.hits).toBe(4);
  expect(extra.hits).toBe(0);
});

test("camera turns steer the feet independently of auto-aim and hard lock takes precedence", () => {
  const { game, player } = setup();
  const input = { ...neutral, lookYaw: Math.PI / 3, x: 1 };
  for (let i = 0; i < 8; i++) game.step([{ ...input, pressed: i === 3 ? ["gun"] : [] }]);
  expect(player.motion.yaw).toBeCloseTo(input.lookYaw);
  expect(player.gun.aimYaw).not.toBeCloseTo(input.lookYaw);
  expect(game.state.dummy.hits).toBe(1);
  for (let i = 0; i < 12; i++) game.step([{ ...input, held: ["focus"] }]);
  expect(player.motion.locked).toBe(true);
  expect(player.motion.yaw).toBeCloseTo(
    Math.atan2(player.motion.x - game.state.dummy.x, player.motion.z - game.state.dummy.z),
  );
});

test("free aim fires forward when the only target is behind the camera heading", () => {
  const { game, player, shots } = setup();
  game.state.dummy.z = player.motion.z + 2;
  const backward = { ...neutral, lookYaw: 0, z: 1 };
  game.step([{ ...backward, pressed: ["gun"] }]);
  for (let i = 1; i < dualPistols.tap.startup; i++) game.step([backward]);
  expect(shots[0]?.hit).toBe(false);
  expect(player.gun.aimYaw).toBeCloseTo(0);
  expect(player.motion.yaw).toBeCloseTo(0);
});
