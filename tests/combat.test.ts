import { expect, test } from "vitest";
import type { Impact } from "../src/sim/combat";
import { createGame } from "../src/sim/game";
import { type ActionInput, neutral } from "../src/sim/input";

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
  expect(game.state.hitstop).toBe(4);
  const impact = game.snapshot();
  game.step([tap]);
  advance(3);
  expect(game.state.dummy).toEqual(impact.dummy);
  expect(player.motion).toEqual(impact.players[0]?.motion);
  expect(player.combat.frame).toBe(0);
  advance(7);
  expect(game.state.hitstop).toBe(5);
  expect(hits[1]?.move).toBe("Cross");
  game.step([tap]);
  advance(12);
  expect(game.state.hitstop).toBe(6);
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
  expect(game.state.hitstop).toBe(8);
  advance(32, hold);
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
  expect(game.state.hitstop).toBe(4);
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
  advance(10, focus);
  expect(player.motion.locked).toBe(true);
  game.step([tap]);
  advance(12);
  game.step([tap]);
  advance(11);
  expect(hits.map((h) => h.tick)).toEqual([6, 17, 30, 42]);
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
  for (let i = 0; i < 7; i++) game.step([focus]);
  expect(game.state.hitstop).toBe(0);
  const player = game.state.players[0];
  expect(player?.motion.locked).toBe(false);
  game.step([focus]);
  expect(player?.motion.locked).toBe(true);
  expect(player?.input.expires.blade).toBe(33);
  for (let i = 0; i < 6; i++) game.step([]);
  expect(player?.input.expires.blade).toBeUndefined();
});
