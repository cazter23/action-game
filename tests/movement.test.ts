import { expect, test } from "vitest";
import { createGame, HZ } from "../src/sim/game";
import { gameConfig } from "../src/sim/gameConfig";
import { neutral } from "../src/sim/input";
import { angleDelta, radius, slide, spawnMotion } from "../src/sim/movement";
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

test("focus supports strafing, holds at close range, releases beyond 10 m and resets all motion", () => {
  const { game, body, walk } = run(true);
  const before = game.snapshot();
  game.step([{ ...neutral, held: ["focus"], pressed: ["focus"] }]);
  walk(1, 0, 8);
  expect(body.locked).toBe(true);
  expect(body.yaw).toBeCloseTo(Math.atan2(body.x, body.z));
  const length = Math.hypot(body.x, body.z);
  walk(-body.x / length, -body.z / length, 30);
  expect(body.locked).toBe(true);
  walk(0, 1, 110);
  expect(body.locked).toBe(false);
  game.reset();
  expect(game.snapshot()).toEqual(before);
  expect(angleDelta(Math.PI - 0.1, -Math.PI + 0.1)).toBeCloseTo(0.2);
});
