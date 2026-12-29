import { expect, test } from "vitest";
import type { Impact } from "../src/sim/combat";
import { createGame } from "../src/sim/game";
import { neutral } from "../src/sim/input";
import { bareFists } from "../src/sim/weapons/bareFists";
import { katana } from "../src/sim/weapons/katana";

function setup() {
  const hits: Impact[] = [];
  const game = createGame({}, (event) => {
    if (event.type === "impact") hits.push(event);
  });
  const player = game.state.players[0];
  if (!player) throw new Error("Missing player");
  const step = (ticks: number) => {
    for (let i = 0; i < ticks; i++) game.step([]);
  };
  return { game, player, body: player.motion, target: game.state.dummy, hits, step };
}

for (const weapon of [bareFists, katana]) {
  const tap = { ...neutral, pressed: [weapon.slot] };
  test.each([
    [0, 4],
    [1, 6],
    [5, 1],
  ])(`${weapon.name} meets a moving target from %im to %im at contact`, (start, height) => {
    const { game, body, target, hits, step } = setup();
    body.y = start;
    target.y = height;
    target.vy = 2;
    game.step([tap]);
    expect(body.y).not.toBeCloseTo(target.y);
    step(weapon.airChain[0].startup - 1);
    expect(body.y).toBeCloseTo(target.y, 6);
    expect(hits.map((h) => h.move)).toEqual([weapon.airChain[0].name]);
  });
  test(`${weapon.name} surges down to a distant locked target and continues on foot`, () => {
    const { game, player, body, target, hits, step } = setup();
    body.y = 4;
    body.z = 9.9;
    player.combat.airHits = 2;
    player.gun.airShots = 1;
    game.step([{ ...tap, held: ["focus"] }]);
    expect(body.y).toBeGreaterThan(0);
    expect(body.y).toBeLessThan(4);
    expect(body.z).toBeLessThan(9.9);
    step(weapon.chain[0].startup - 1);
    expect(body.y).toBe(0);
    expect(body.vy).toBe(0);
    expect(body.z - target.z).toBeCloseTo(weapon.standOff);
    expect(player.combat.airHits).toBe(0);
    expect(player.gun.airShots).toBe(0);
    expect(hits.map((h) => h.move)).toEqual([weapon.chain[0].name]);
    game.step([tap]);
    step(14);
    expect(hits[1]?.move).toBe(weapon.chain[1].name);
  });
  test(`${weapon.name} distinguishes a released press from a held slam`, () => {
    const { game, body, hits, step } = setup();
    body.y = 3;
    game.step([{ ...tap, held: [weapon.slot] }]);
    game.step([{ ...neutral, held: [weapon.slot] }]);
    step(8);
    expect(body.y).toBe(0);
    expect(hits.map((h) => h.move)).toEqual([weapon.chain[0].name]);
  });
}
test("a blade tap buffered on a grounded launch pursues with the same blade", () => {
  const { game, body, target, hits, step } = setup();
  game.step([{ ...neutral, pressed: ["blade"], held: ["blade"] }]);
  for (let i = 1; i < katana.hold; i++) game.step([{ ...neutral, held: ["blade"] }]);
  step(katana.heavy.startup - katana.hold);
  expect(body.y).toBe(0);
  game.step([{ ...neutral, pressed: ["blade"] }]);
  step(katana.heavy.stop + katana.airChain[0].startup - 1);
  expect(hits.map((h) => h.move)).toEqual(["Rising Cut", "Air Slash I"]);
  expect(body.y).toBeCloseTo(target.y);
});

test("a hard-locked air jab covers the full lock distance without teleporting", () => {
  const { game, body, target, hits, step } = setup();
  body.z = 10;
  target.y = 3;
  game.step([{ ...neutral, held: ["focus"], pressed: ["fists"] }]);
  expect(body.z).toBeGreaterThan(8);
  step(bareFists.airChain[0].startup - 1);
  expect(hits[0]?.move).toBe("Air Jab");
  expect(body.y).toBeCloseTo(target.y);
});

test("an unlocked out-of-range tap stays in the air and misses", () => {
  const { game, body, hits, step } = setup();
  body.y = 3;
  body.z = 9;
  game.step([{ ...neutral, pressed: ["fists"] }]);
  step(6);
  expect(body.y).toBeGreaterThan(3);
  expect(body.z).toBeGreaterThan(8);
  expect(hits).toHaveLength(0);
});

test("a falling target that touches down during a committed jab is still caught", () => {
  const { game, body, target, hits, step } = setup();
  body.y = 1;
  target.y = 0.23;
  target.vy = -3;
  game.step([{ ...neutral, pressed: ["fists"] }]);
  step(4);
  expect(target.y).toBe(0);
  expect(body.y).toBe(0);
  expect(hits).toHaveLength(1);
});

for (const weapon of [bareFists, katana]) {
  test.each([true, false])(
    `${weapon.name} eases into and out of vertical pursuit (rising: %s)`,
    (rising) => {
      const { game, body, target, hits, step } = setup();
      body.y = rising ? 0 : 4;
      target.y = rising ? 4 : 0;
      const ticks = rising ? weapon.airChain[0].startup : weapon.chain[0].startup;
      const heights = [body.y];
      game.step([{ ...neutral, pressed: [weapon.slot] }]);
      for (let i = 1; i < ticks; i++) {
        heights.push(body.y);
        expect(hits).toHaveLength(0);
        step(1);
      }
      heights.push(body.y);
      const distances = heights
        .slice(1)
        .map((height, i) => (height - (heights[i] ?? 0)) * (rising ? 1 : -1));
      expect(distances.every((d) => d > 0)).toBe(true);
      const peak = Math.max(...distances);
      expect(distances[0]).toBeLessThan(peak * 0.6);
      expect(distances.at(-1)).toBeLessThan(peak * 0.6);
      expect(body.y).toBeCloseTo(target.y, 6);
      expect(hits).toHaveLength(1);
    },
  );
}
