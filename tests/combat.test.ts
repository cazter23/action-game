import { expect, test } from "vitest";
import { applyTargetReaction, collectHits, type Impact } from "../src/sim/combat";
import { createGame, HZ } from "../src/sim/game";
import { gameConfig } from "../src/sim/gameConfig";
import { type ActionInput, neutral } from "../src/sim/input";
import { verticalHitRange } from "../src/sim/movement";
import { liveTargets, selectTarget } from "../src/sim/targeting";

const focus: ActionInput = { ...neutral, held: ["focus"] };
const tap: ActionInput = { ...neutral, pressed: ["fists"] };
const hold: ActionInput = { ...neutral, held: ["fists"] };

function drill() {
  const hits: Impact[] = [];
  const game = createGame({}, (event) => {
    if (event.type === "impact") hits.push(event);
  });
  const player = game.state.players[0];
  if (!player) throw new Error("No player");
  function advance(n: number, input: ActionInput = neutral) {
    for (let i = 0; i < n; i++) game.step([input]);
  }
  return { game, player, hits, advance };
}

test("a jab freezes motion but a tap in hitstop chains once into cross and hook", () => {
  const { game, player, hits, advance } = drill();
  game.step([tap]);
  advance(5);
  expect(hits.map((h) => h.move)).toEqual(["Jab"]);
  expect(game.state.hitstop).toBe(7);
  const impact = game.snapshot();
  game.step([tap]);
  advance(6);
  expect(game.state.dummy).toEqual(impact.dummy);
  expect(player.motion).toEqual(impact.players[0]?.motion);
  expect(player.combat.frame).toBe(0);
  advance(6);
  expect(game.state.hitstop).toBe(8);
  expect(hits[1]?.move).toBe("Cross");
  game.step([tap]);
  advance(15);
  expect(game.state.hitstop).toBe(9);
  expect(hits[2]?.move).toBe("Hook");
  advance(50);
  expect(hits).toHaveLength(3);
  expect(player.combat.phase).toBe("idle");
  game.step([tap]);
  advance(6);
  expect(hits[3]?.move).toBe("Jab");
});

test("held blow commits at 14 ticks, breaks guard once and displaces the dummy", () => {
  const { game, hits, advance } = drill();
  const before = game.snapshot();
  game.step([{ ...tap, held: hold.held }]);
  advance(13, hold);
  expect(hits).toHaveLength(0);
  advance(4, hold);
  expect(hits[0]).toMatchObject({ move: "Breaker", heavy: true, brokeGuard: true });
  expect(game.state.hitstop).toBe(10);
  advance(game.state.hitstop + 24, hold);
  expect(game.state.dummy.z).toBeCloseTo(-4.2);
  expect(game.state.dummy.guardDown).toBe(156);
  advance(156, hold);
  expect(hits).toHaveLength(1);
  expect(game.state.dummy.guardDown).toBe(0);
  game.reset();
  expect(game.snapshot()).toEqual(before);
});

test("release before commitment gives a light, reset mid-freeze clears everything", () => {
  const { game, hits, advance } = drill();
  const before = game.snapshot();
  game.step([{ ...tap, held: hold.held }]);
  advance(12, hold);
  advance(1);
  expect(hits[0]?.heavy).toBe(false);
  expect(game.state.hitstop).toBe(7);
  game.reset();
  expect(game.snapshot()).toEqual(before);
});

test.each([
  [6, -1, true],
  [6, 1, false],
  [6.1, -1, false],
  [5, 0, false],
] as const)("at %sm, input %s gives hit %s", (distance, z, expected) => {
  const { game, hits, advance, player } = drill();
  player.motion.z = distance;
  game.step([{ ...tap, z }]);
  advance(5);
  expect(hits.length).toBe(Number(expected));
  if (expected) expect(player.motion.z).toBeCloseTo(1.02);
  else expect(game.state.hitstop).toBe(0);
});

test("lunges respect solid props and cannot punch through a distant obstacle", () => {
  const { game, hits, advance, player } = drill();
  player.motion.z = 5;
  game.stage.rooms[0].props.push({ kind: "parapet", center: [0, 0.5, 2], size: [3, 1, 0.1] });
  game.step([{ ...tap, z: -1 }]);
  advance(10);
  expect(hits).toHaveLength(0);
  expect(player.motion.z).toBeGreaterThan(2.35);
});

test("lock follows knockback and a second heavy stops at the rooftop boundary", () => {
  const { game, player, advance, hits } = drill();
  game.state.dummy.z = -9;
  player.motion.z = -6;
  const lockedHeavy: ActionInput = { ...hold, held: ["fists", "focus"] };
  game.step([{ ...lockedHeavy, pressed: ["focus", "fists"] }]);
  advance(50, lockedHeavy);
  expect(game.state.dummy.z).toBeCloseTo(-11.465);
  expect(player.motion.locked).toBe(true);
  game.step([{ ...lockedHeavy, pressed: tap.pressed }]);
  advance(40, lockedHeavy);
  expect(hits[1]).toMatchObject({ heavy: true, brokeGuard: false });
  expect(game.state.dummy.z).toBeCloseTo(-11.465);
});

test("buffered jab catches a retreating hook target, focus survives hitstop", () => {
  const { game, advance, player, hits } = drill();
  game.step([tap]);
  advance(5);
  game.step([{ ...focus, pressed: ["focus", "fists"] }]);
  advance(12, focus);
  expect(player.motion.locked).toBe(true);
  game.step([tap]);
  advance(15);
  game.step([tap]);
  advance(14);
  expect(hits.map((h) => h.tick)).toEqual([6, 19, 35, 50]);
  expect(hits.map((h) => h.move)).toEqual(["Jab", "Cross", "Hook", "Jab"]);
});

test("heavy freeze preserves buffered actions and emits one swing before impact", () => {
  const events: Array<[string, number]> = [];
  const game = createGame({}, (event) => {
    if (event.type === "swing" || event.type === "impact") events.push([event.type, event.tick]);
  });
  game.step([{ ...hold, pressed: tap.pressed }]);
  for (let i = 1; i < 18; i++) game.step([hold]);
  expect(events).toEqual([
    ["swing", 15],
    ["impact", 18],
  ]);
  game.step([{ ...focus, pressed: ["focus", "blade"] }]);
  for (let i = 0; i < 9; i++) game.step([focus]);
  expect(game.state.hitstop).toBe(0);
  const player = game.state.players[0];
  expect(player?.motion.locked).toBe(false);
  game.step([focus]);
  expect(player?.motion.locked).toBe(true);
  expect(player?.input.expires.blade).toBe(35);
  for (let i = 0; i < 6; i++) game.step([]);
  expect(player?.input.expires.blade).toBeUndefined();
});

test("collectHits supports multi-target arc sweeps sorted nearest-first with cone and height limits", () => {
  const game = createGame({ extra: true });
  const player = game.state.players[0];
  const extra = game.state.extra;
  if (!player || !extra) throw new Error("Missing combatants");
  const primary = game.state.dummy;
  const body = player.motion;
  body.x = 0;
  body.y = 0;
  body.z = 0;

  // Both targets inside forward cone (yaw 0 faces -Z); extra is closer than primary.
  primary.x = 0.4;
  primary.y = 0;
  primary.z = -1.9;
  extra.x = -0.35;
  extra.y = 0;
  extra.z = -1.3;
  const arc = { kind: "arc", reach: 2.3, halfAngle: Math.PI / 3 } as const;
  expect(collectHits(body, 0, arc, liveTargets(game.state), primary)).toEqual([extra, primary]);

  // Target behind the player or outside cone / reach is excluded.
  extra.x = 0;
  extra.z = 1.2;
  expect(collectHits(body, 0, arc, liveTargets(game.state), primary)).toEqual([primary]);

  extra.x = 2;
  extra.z = -0.2;
  expect(collectHits(body, 0, arc, liveTargets(game.state), primary)).toEqual([primary]);

  primary.x = 0;
  primary.z = -2.5;
  expect(collectHits(body, 0, arc, liveTargets(game.state), primary)).toEqual([]);

  // Target at or beyond verticalHitRange is excluded.
  primary.z = -1.5;
  primary.y = verticalHitRange;
  expect(collectHits(body, 0, arc, liveTargets(game.state), primary)).toEqual([]);

  // Equal distance prefers primary; point-blank overlap hits cleanly without NaN.
  primary.x = 0;
  primary.y = 0;
  primary.z = -1;
  extra.x = 0;
  extra.y = 0;
  extra.z = -1;
  expect(collectHits(body, 0, arc, [extra, primary], primary)).toEqual([primary, extra]);
  primary.z = 0;
  expect(collectHits(body, 0, arc, [primary], primary)).toEqual([primary]);
});

test("collectHits with capsule hits only the primary target even if extra overlaps the ray", () => {
  const game = createGame({ extra: true });
  const player = game.state.players[0];
  const extra = game.state.extra;
  if (!player || !extra) throw new Error("Missing combatants");
  const primary = game.state.dummy;
  player.motion.x = 0;
  player.motion.y = 0;
  player.motion.z = 0;
  primary.x = 0;
  primary.y = 0;
  primary.z = -1.1;
  extra.x = 0;
  extra.y = 0;
  extra.z = -0.7;
  const capsule = { kind: "capsule", reach: 1.32, radius: 0.44 } as const;
  expect(collectHits(player.motion, 0, capsule, liveTargets(game.state), primary)).toEqual([
    primary,
  ]);
  expect(collectHits(player.motion, 0, capsule, [extra], primary)).toEqual([]);
});

test("selectTarget respects an explicit range override", () => {
  const game = createGame();
  const player = game.state.players[0];
  if (!player) throw new Error("Missing player");
  player.motion.x = 0;
  player.motion.z = 5;
  const forward = { x: 0, z: -1 };
  expect(selectTarget(game.state, player, false, forward)).toBe("primary");
  expect(selectTarget(game.state, player, false, forward, 4.5)).toBeNull();
  player.motion.z = 7.5;
  expect(selectTarget(game.state, player, false, forward)).toBeNull();
  expect(selectTarget(game.state, player, false, forward, 8)).toBe("primary");
});

test("swing and impact events report slot, y, and reaction, and reset restores combat.slot", () => {
  const swings: Array<{ slot: string; move: string; heavy: boolean }> = [];
  const impacts: Impact[] = [];
  const game = createGame({}, (event) => {
    if (event.type === "swing")
      swings.push({ slot: event.slot, move: event.move, heavy: event.heavy });
    if (event.type === "impact") impacts.push(event);
  });
  const player = game.state.players[0];
  if (!player) throw new Error("Missing player");
  game.step([tap]);
  for (let i = 0; i < 5; i++) game.step([neutral]);
  expect(swings[0]).toEqual({ slot: "fists", move: "Jab", heavy: false });
  expect(impacts[0]).toMatchObject({ slot: "fists", move: "Jab", y: 0, reaction: "stagger" });

  for (let i = 0; i < 40; i++) game.step([neutral]);
  game.step([{ ...tap, held: hold.held }]);
  for (let i = 0; i < 17; i++) game.step([hold]);
  expect(swings[1]).toEqual({ slot: "fists", move: "Breaker", heavy: true });
  expect(impacts[1]).toMatchObject({ slot: "fists", move: "Breaker", y: 0, reaction: "knockdown" });

  player.combat.slot = "blade";
  game.reset();
  expect(game.state.players[0]?.combat.slot).toBe("fists");
});

test("launch uses juggleGravity during hang-time then full gravity until clean landing", () => {
  const { game, advance } = drill();
  const dummy = game.state.dummy;
  const v = gameConfig.vertical;
  const dt = 1 / HZ;

  applyTargetReaction(dummy, "launch");
  expect(dummy.vy).toBe(v.launchVy);
  expect(dummy.juggleTicks).toBe(v.juggleTicks);
  expect(dummy.juggleCount).toBe(0);
  expect(dummy.slammed).toBe(false);

  advance(1);
  expect(dummy.vy).toBeCloseTo(v.launchVy - v.juggleGravity * dt);
  expect(dummy.y).toBeGreaterThan(0);
  expect(dummy.juggleTicks).toBe(v.juggleTicks - 1);

  advance(v.juggleTicks - 1);
  expect(dummy.juggleTicks).toBe(0);
  const vyAtEndOfHang = dummy.vy;
  advance(1);
  expect(dummy.vy).toBeCloseTo(vyAtEndOfHang - v.gravity * dt);

  for (let i = 0; i < 120 && (dummy.y > 0 || dummy.vy > 0); i++) advance(1);
  expect(dummy.y).toBe(0);
  expect(dummy.vy).toBe(0);
  expect(dummy.juggleTicks).toBe(0);
  expect(dummy.juggleCount).toBe(0);
  expect(dummy.slammed).toBe(false);
});

test("juggle pops diminish while airborne and do nothing to a grounded target", () => {
  const { game } = drill();
  const dummy = game.state.dummy;
  const v = gameConfig.vertical;

  applyTargetReaction(dummy, "juggle");
  expect(dummy.y).toBe(0);
  expect(dummy.vy).toBe(0);
  expect(dummy.juggleCount).toBe(0);

  dummy.y = 1.5;
  dummy.vy = -1;
  applyTargetReaction(dummy, "juggle");
  const firstVy = dummy.vy;
  expect(firstVy).toBeCloseTo(v.juggleVy);
  expect(dummy.juggleCount).toBe(1);
  expect(dummy.juggleTicks).toBe(v.juggleTicks);

  dummy.vy = -1;
  applyTargetReaction(dummy, "juggle");
  expect(dummy.vy).toBeLessThan(firstVy);
  expect(dummy.vy).toBeCloseTo(v.juggleVy * 0.88);
  expect(dummy.juggleCount).toBe(2);
});
