import { expect, test } from "vitest";
import { createGame, HZ } from "../src/sim/game";
import { gameConfig } from "../src/sim/gameConfig";
import { neutral } from "../src/sim/input";
import {
  angleDelta,
  capsuleHeight,
  radius,
  slide,
  spawnMotion,
  stepVertical,
} from "../src/sim/movement";
import { dojo } from "../src/sim/stages";

function run(focus = false) {
  const game = createGame();
  const body = game.state.players[0]?.motion;
  if (!body) throw new Error("Missing character");
  function walk(x: number, z: number, count: number) {
    for (let i = 0; i < count; i++) game.step([{ ...neutral, x, z, held: focus ? ["focus"] : [] }]);
  }
  return { game, body, walk };
}

test("movement accelerates, caps diagonals, preserves analog speed and brakes", () => {
  const { body, walk } = run();
  walk(1, -1, 1);
  expect(body.vx).toBeGreaterThan(0);
  expect(body.vx).toBeLessThan(gameConfig.movement.speed);
  walk(1, -1, 12);
  expect(Math.hypot(body.vx, body.vz)).toBeCloseTo(gameConfig.movement.speed);
  expect(body.yaw).toBeCloseTo(-Math.PI / 4);
  walk(0, 0.5, 20);
  expect(body.vz).toBeCloseTo(gameConfig.movement.speed / 2);
  walk(0, 0, 5);
  expect(body.vz).toBe(0);
  const stopped = body.distance;
  walk(0, 0, HZ);
  expect(body.distance).toBe(stopped);
});

test("slide preserves tangent velocity and halts at both faces of a corner", () => {
  const { body, walk } = run();
  walk(1, 0, 2 * HZ);
  const edge = 12 - 0.35 / 2 - radius;
  expect(body.x).toBeCloseTo(edge);
  walk(1, -1, 12);
  expect(body.vx).toBeCloseTo(0);
  expect(body.vz).toBeLessThan(-4);
  walk(1, -1, 4 * HZ);
  expect(body.z).toBeCloseTo(-edge);
  expect(body.vz).toBeCloseTo(0);
  walk(-1, 1, 1);
  expect(body.x).toBeLessThan(edge);
  expect(body.z).toBeGreaterThan(-edge);
});

test("a long displacement cannot skip a thin prop", () => {
  const room = structuredClone(dojo.rooms[0]);
  room.props.push({ kind: "parapet", center: [0, 0.5, 0], size: [3, 1, 0.04] });
  const body = spawnMotion(room);
  slide(body, room, 0, -10);
  expect(body.z).toBeCloseTo(radius + 0.02);
});

test("focus supports strafing, holds at close range, releases beyond lockRange and resets all motion", () => {
  const { game, body, walk } = run(true);
  const before = game.snapshot();
  game.step([{ ...neutral, held: ["focus"], pressed: ["focus"] }]);
  walk(1, 0, 8);
  expect(body.locked).toBe(true);
  expect(body.yaw).toBeCloseTo(Math.atan2(body.x, body.z));
  const length = Math.hypot(body.x, body.z);
  walk(-body.x / length, -body.z / length, 30);
  expect(body.locked).toBe(true);
  game.state.dummy.z = -5;
  walk(0, 1, 110);
  expect(body.z - game.state.dummy.z).toBeGreaterThan(gameConfig.lockRange);
  expect(body.locked).toBe(false);
  game.reset();
  expect(game.snapshot()).toEqual(before);
  expect(angleDelta(Math.PI - 0.1, -Math.PI + 0.1)).toBeCloseTo(0.2);
});

test("stepVertical follows a ballistic arc, clamps on landing, and freezes during hitstop", () => {
  const { game, body } = run();
  const dt = 1 / HZ;
  expect(stepVertical(body, dt)).toBe(true);
  expect(body.y).toBe(0);
  expect(body.vy).toBe(0);

  body.vy = 6;
  const expectedFirstVy = 6 - gameConfig.vertical.gravity * dt;
  const expectedFirstY = expectedFirstVy * dt;
  game.step([neutral]);
  expect(body.vy).toBeCloseTo(expectedFirstVy);
  expect(body.y).toBeCloseTo(expectedFirstY);

  const frozenY = body.y;
  const frozenVy = body.vy;
  game.state.hitstop = 3;
  game.step([neutral]);
  game.step([neutral]);
  game.step([neutral]);
  expect(body.y).toBe(frozenY);
  expect(body.vy).toBe(frozenVy);

  for (let i = 0; i < HZ && (body.y > 0 || body.vy > 0); i++) {
    game.step([neutral]);
  }
  expect(body.y).toBe(0);
  expect(body.vy).toBe(0);
});

test("slide passes over low interior props when airborne while clamping room perimeter", () => {
  const room = structuredClone(dojo.rooms[0]);
  room.props.push({ kind: "parapet", center: [0, 0.5, 0], size: [3, 1, 0.2] });
  const body = spawnMotion(room);
  body.y = 1.5;
  slide(body, room, 0, -4);
  expect(body.z).toBeCloseTo(room.spawn[1] - 4);

  const edgeX = room.width / 2 - radius;
  slide(body, room, 30, 0);
  expect(body.x).toBeCloseTo(edgeX);
});

test("airborne bodies skip horizontal capsule separation and reset restores y/vy", () => {
  const game = createGame({ extra: true });
  const before = game.snapshot();
  const player = game.state.players[0];
  if (!player || !game.state.extra) throw new Error("Missing combatants");
  const target = game.state.dummy;
  player.motion.x = target.x + 0.2;
  player.motion.z = target.z;
  player.motion.y = capsuleHeight + 0.15;
  player.motion.vy = 2;
  game.state.extra.x = target.x + 0.2;
  game.state.extra.z = target.z;
  game.state.extra.y = capsuleHeight + 0.15;
  game.state.extra.vy = 2;

  const expectedPlayerX = player.motion.x;
  const expectedExtraX = game.state.extra.x;
  game.step([neutral]);
  expect(player.motion.x).toBeCloseTo(expectedPlayerX);
  expect(game.state.extra.x).toBeCloseTo(expectedExtraX);

  game.reset();
  expect(game.state.players[0]?.motion.y).toBe(0);
  expect(game.state.players[0]?.motion.vy).toBe(0);
  expect(game.state.extra?.y).toBe(0);
  expect(game.state.extra?.vy).toBe(0);
  expect(game.snapshot()).toEqual(before);
});

test("stepVertical clamps terminal fall speed and grounded punches miss airborne targets", () => {
  const { game, body } = run();
  body.y = 10;
  body.vy = -gameConfig.vertical.maxFallSpeed;
  expect(stepVertical(body, 1 / HZ)).toBe(false);
  expect(body.vy).toBe(-gameConfig.vertical.maxFallSpeed);

  game.reset();
  // Commit a ground jab before the target rises. An already airborne target
  // would select a pursuit attack instead of testing vertical separation.
  game.step([{ ...neutral, pressed: ["fists"] }]);
  expect(game.state.players[0]?.combat.air).toBe(false);
  game.state.dummy.y = 2;
  game.state.dummy.vy = 4;
  for (let i = 0; i < 5; i++) game.step([neutral]);
  expect(game.state.dummy.hits).toBe(0);
});
