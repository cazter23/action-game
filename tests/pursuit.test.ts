import { expect, test } from "vitest";
import type { Impact } from "../src/sim/combat";
import { createGame } from "../src/sim/game";
import { gameConfig } from "../src/sim/gameConfig";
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
  test.each([9.9, 14])(
    `${weapon.name} descends diagonally to a locked target at %im and continues on foot`,
    (distance) => {
      const { game, player, body, target, hits, step } = setup();
      body.y = 4;
      body.z = 9.9;
      target.z = body.z - distance;
      player.combat.airHits = 2;
      player.gun.airShots = 1;
      const opener = distance === 14 ? weapon.groundZip : weapon.chain[0];
      game.step([{ ...tap, held: ["focus"] }]);
      expect(body.y).toBeGreaterThan(0);
      expect(body.y).toBeLessThan(4);
      expect(body.z - target.z).toBeLessThan(distance);
      for (let frame = 1; frame < opener.startup; frame++) {
        const gap = body.z - target.z - weapon.standOff;
        expect(body.y / 4).toBeCloseTo(gap / (distance - weapon.standOff), 2);
        expect(hits).toHaveLength(0);
        step(1);
      }
      expect(body.y).toBe(0);
      expect(body.vy).toBe(0);
      expect(body.z - target.z).toBeCloseTo(weapon.standOff);
      expect(player.combat.airHits).toBe(0);
      expect(player.gun.airShots).toBe(0);
      expect(hits.map((h) => h.move)).toEqual([opener.name]);
      game.step([tap]);
      step(14);
      expect(hits[1]?.move).toBe(weapon.chain[1].name);
    },
  );
  test(`${weapon.name} distinguishes a released press from a held slam`, () => {
    const { game, body, target, hits, step } = setup();
    body.y = 3;
    body.z = 3;
    game.step([{ ...tap, held: [weapon.slot] }]);
    for (let i = 0; i < 4; i++) game.step([{ ...neutral, held: [weapon.slot] }]);
    expect(body.z).toBe(3);
    const height = body.y;
    step(1);
    expect(body.y).toBeLessThan(height);
    expect(body.z - target.z).toBeLessThan(3);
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

for (const weapon of [bareFists, katana]) {
  const tap = { ...neutral, held: ["focus"] as const, pressed: [weapon.slot] };
  test(`${weapon.name} rushes a distant lock once and continues the normal chain`, () => {
    const { game, body, target, hits, step, player } = setup();
    const initial = game.snapshot();
    body.z = 9;
    target.z = -5;
    game.step([tap]);
    expect(player.combat.zip).toBe("rushing");
    expect(body.z).toBeGreaterThan(8);
    step(weapon.groundZip.startup - 2);
    expect(hits).toHaveLength(0);
    step(1);
    expect(body.z - target.z).toBeCloseTo(weapon.standOff);
    expect(hits[0]).toMatchObject({ move: weapon.groundZip.name, heavy: false });
    game.step([tap]);
    step(weapon.chain[0].stop + weapon.chain[1].startup - 1);
    expect(hits.map((h) => h.move)).toEqual([weapon.groundZip.name, weapon.chain[1].name]);
    game.reset();
    expect(game.snapshot()).toEqual(initial);
  });
  test(`${weapon.name} follows a pistol hit into a zip without focus`, () => {
    const { game, body, target, hits, step } = setup();
    body.z = 8;
    target.z = -5;
    game.step([{ ...neutral, pressed: ["gun"] }]);
    step(2);
    game.step([{ ...neutral, pressed: [weapon.slot], held: [weapon.slot] }]);
    step(game.state.hitstop + weapon.groundZip.startup);
    expect(hits.map((h) => h.move)).toEqual(["Snap Shot", weapon.groundZip.name]);
  });
  test.each([
    [-1, true],
    [0, false],
    [1, false],
  ])(`${weapon.name} only assists an unlocked zip toward the target (z: %i)`, (z, rushes) => {
    const { game, body, hits, step } = setup();
    body.z = 7.5;
    game.step([{ ...neutral, z, pressed: [weapon.slot] }]);
    step(weapon.groundZip.startup - 1);
    expect(hits.map((h) => h.move)).toEqual(rushes ? [weapon.groundZip.name] : []);
  });
  test(`${weapon.name} held heavy stays local at zip distance`, () => {
    const { game, body, hits, player } = setup();
    body.z = 9;
    const held = ["focus", weapon.slot] as const;
    game.step([{ ...tap, held }]);
    for (let i = 1; i < weapon.heavy.startup; i++) game.step([{ ...neutral, held }]);
    expect(hits).toHaveLength(0);
    expect(body.z).toBeGreaterThan(8);
    expect(player.combat.heavy).toBe(true);
  });
}
test("zip stops at solid cover and clears on restart mid-rush", () => {
  const { game, body, step, hits } = setup();
  const initial = game.snapshot();
  body.z = 9;
  game.stage.rooms[0].props.push({ kind: "parapet", center: [0, 0.6, 5], size: [4, 1.2, 0.2] });
  game.step([{ ...neutral, held: ["focus"], pressed: ["fists"] }]);
  step(5);
  expect(body.z).toBeGreaterThan(5);
  expect(body.z).toBeLessThan(7);
  const mid = game.snapshot();
  game.reset();
  expect(game.snapshot()).toEqual(initial);
  const restarted = game.state.players[0];
  if (!restarted) throw new Error("Missing player");
  restarted.motion.z = 9;
  game.step([{ ...neutral, held: ["focus"], pressed: ["fists"] }]);
  step(11);
  expect(hits).toHaveLength(0);
  expect(restarted.motion.z).toBeGreaterThan(5);
  expect(mid.players[0]?.combat.zip).toBe("rushing");
  game.reset();
  expect(game.snapshot()).toEqual(initial);
});

for (const weapon of [bareFists, katana]) {
  test(`${weapon.name} hard-locked air pursuit reaches an airborne target at full 14m lock range`, () => {
    const { game, body, target, hits, step } = setup();
    body.z = 9;
    target.z = -5;
    target.y = 3;
    game.step([{ ...neutral, held: ["focus"], pressed: [weapon.slot] }]);
    expect(body.z).toBeGreaterThan(7);
    step(weapon.groundZip.startup - 1);
    expect(hits[0]?.move).toBe(weapon.airChain[0].name);
    expect(body.y).toBeCloseTo(target.y, 4);
    expect(body.z - target.z).toBeCloseTo(weapon.standOff, 2);
  });
}

test("pending ground zip holds position while strafing, then rushes straight and clears zip on idle", () => {
  const { game, player, body, target, hits, step } = setup();
  body.z = 9;
  target.z = -5;
  // Hold blade for 3 ticks while strafing right and locked on.
  game.step([{ ...neutral, x: 1, held: ["focus", "blade"], pressed: ["blade"] }]);
  game.step([{ ...neutral, x: 1, held: ["focus", "blade"] }]);
  game.step([{ ...neutral, x: 1, held: ["focus", "blade"] }]);
  expect(player.combat.zip).toBe("pending");
  expect(body.x).toBe(0);
  expect(body.z).toBe(9);
  // Release on tick 4 -> commits straight zip rush and lands Zip Cut.
  game.step([{ ...neutral, x: 1, held: ["focus"] }]);
  expect(player.combat.zip).toBe("rushing");
  step(katana.groundZip.startup - 1);
  expect(hits[0]?.move).toBe("Zip Cut");
  // Let hitstop and recovery expire -> zip state clears on idle.
  step(katana.chain[0].stop + katana.chain[0].recovery + 2);
  expect(player.combat.phase).toBe("idle");
  expect(player.combat.zip).toBe("none");
});

test.each([true, false])("pending zip respects its reach on release (locked: %s)", (locked) => {
  const { game, player, body, target, hits, step } = setup();
  const range = locked ? gameConfig.lockRange : gameConfig.combat.softZipRange;
  body.z = 9;
  target.z = body.z - range + 0.1;
  game.step([
    {
      ...neutral,
      z: locked ? 0 : -1,
      held: locked ? ["focus", "fists"] : ["fists"],
      pressed: ["fists"],
    },
  ]);
  expect(player.combat.zip).toBe("pending");
  target.z -= 0.2;
  game.step([{ ...neutral, held: locked ? ["focus"] : [] }]);
  expect(player.combat.zip).toBe("none");
  step(bareFists.groundZip.startup);
  expect(hits).toHaveLength(0);
  expect(body.z).toBeGreaterThan(8.5);
});

test("blocked diagonal dive lands cleanly on the player's side of cover without floating", () => {
  const { game, player, body, target, hits, step } = setup();
  body.y = 4;
  body.z = 9;
  target.z = -5;
  game.stage.rooms[0].props.push({ kind: "parapet", center: [0, 3, 5], size: [4, 6, 0.2] });
  game.step([{ ...neutral, held: ["focus"], pressed: ["fists"] }]);
  step(bareFists.groundZip.startup - 1);
  expect(hits).toHaveLength(0);
  expect(body.z).toBeGreaterThan(5);
  expect(body.y).toBe(0);
  expect(body.vy).toBe(0);
  expect(player.combat.phase).toBe("recovery");
});

test("grunt going down mid-pending cancels ground zip instead of rushing a downed target", () => {
  const hits: Impact[] = [];
  const game = createGame({ opponent: "grunt" }, (event) => {
    if (event.type === "impact") hits.push(event);
  });
  const player = game.state.players[0];
  const grunt = game.state.grunt;
  if (!player || !grunt) throw new Error("Missing duelists");
  player.motion.z = 9;
  grunt.z = -4;
  game.step([{ ...neutral, held: ["focus", "fists"], pressed: ["fists"] }]);
  expect(player.combat.zip).toBe("pending");
  grunt.phase = "down";
  grunt.timer = grunt.duration = 20;
  game.step([{ ...neutral, held: ["focus"] }]);
  expect(player.combat.zip).toBe("none");
  expect(player.combat.tracking).toBe(false);
  expect(player.motion.z).toBeGreaterThan(8.5);
  for (let i = 0; i < 12; i++) game.step([]);
  expect(hits).toHaveLength(0);
});
