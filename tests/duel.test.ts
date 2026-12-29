import { expect, test } from "vitest";
import { createGame, type SimEvent } from "../src/sim/game";
import { type ActionInput, neutral } from "../src/sim/input";

function duel() {
  const events: SimEvent[] = [];
  const game = createGame({ opponent: "grunt" }, (e) => events.push(e));
  const g = game.state.grunt,
    p = game.state.players[0];
  if (!g || !p) throw new Error("Missing combatants");
  function advance(n: number, input: ActionInput = neutral) {
    for (let i = 0; i < n; i++) game.step([input]);
  }
  function until(test: () => boolean) {
    for (let i = 0; i < 450 && !test(); i++) game.step([]);
    expect(test()).toBe(true);
  }
  function windup(remaining: number) {
    until(() => g?.phase === "windup" && g.timer === remaining);
  }
  function press(action: "fists" | "parry" | "dodge") {
    game.step([{ ...neutral, pressed: [action] }]);
  }
  return { game, p, g, advance, until, windup, press, events };
}

test("grunt closes and circles before swinging, missing outside its committed arc", () => {
  const { g, p, advance, windup } = duel();
  advance(18);
  expect(g.z).toBeGreaterThan(0);
  expect(g.x).not.toBe(0);
  windup(10);
  expect(g.rush).toBe(false);
  advance(10, { ...neutral, z: 1 });
  expect(p.defense.hp).toBe(100);
  expect(g.phase).toBe("recover");
});
test.each([
  [1, "parry", 100, 48],
  [8, "parry", 100, 48],
  [9, "deflect", 100, 22],
  [16, "deflect", 100, 22],
  [17, "block", 96, 33],
  [22, "block", 96, 33],
  [23, "hurt", 84, 33],
] as const)("defending with %i ticks left yields %s", (remaining, result, hp, timer) => {
  const { game, p, g, press, windup, advance, events } = duel();
  expect(p.motion.locked).toBe(false);
  windup(remaining);
  press("parry");
  advance(remaining - 1);
  expect(p.defense.hp).toBe(hp);
  expect(g.timer).toBe(timer);
  expect(g.phase).toBe(hp === 100 ? "stagger" : "recover");
  expect(events.at(-1)).toMatchObject({ type: "defense", result });
  expect(events.filter((e) => e.type === "tell")).toHaveLength(1);
  expect(game.state.slow).toBe(result === "parry" ? 9 : 0);
  if (hp === 100) {
    press("fists");
    advance(19);
    expect(g.hp).toBe(110);
  }
});
test("a red rush breaks parry, knocks the player down and permits recovery", () => {
  const { g, p, press, windup, advance, until } = duel();
  windup(1);
  advance(1);
  windup(1);
  expect(g.rush).toBe(true);
  press("parry");
  expect(p.defense.action).toBe("down");
  expect(p.defense.hp).toBe(56);
  until(() => p.defense.action === "ready");
});
test.each([1, 5, 6, 12])("dodge %i ticks before the rush", (remaining) => {
  const { g, p, press, windup, advance, game } = duel();
  windup(1);
  advance(1);
  windup(remaining);
  expect(g.rush).toBe(true);
  press("dodge");
  advance(remaining - 1);
  expect(p.defense.hp).toBe(84);
  expect(game.state.slow).toBe(remaining <= 5 ? 21 : 0);
  if (remaining <= 5) {
    const before = g.timer;
    advance(21);
    expect(game.state.slow).toBe(0);
    expect(before - g.timer).toBe(7);
  }
});
test("defeat disables combat, switching and rematching reset all state", () => {
  const { game, advance, p, press } = duel();
  const initial = game.snapshot();
  advance(1300);
  expect(p.defense.action).toBe("out");
  expect(p.defense.hp).toBe(0);
  press("fists");
  advance(30);
  expect(game.state.grunt?.hits).toBe(0);
  game.reset();
  expect(game.snapshot()).toEqual(initial);
  game.reset("dummy");
  expect(game.snapshot()).toEqual(createGame().snapshot());
  game.reset("grunt");
  expect(game.snapshot()).toEqual(initial);
});
test("punch interrupts cyan and heavy knocks down, then a fresh chain can win", () => {
  const { g, game, advance, press, windup, until, p } = duel();
  windup(16);
  press("fists");
  advance(5);
  expect(g.phase).toBe("stagger");
  advance(18);
  game.step([{ ...neutral, pressed: ["fists"], held: ["fists"] }]);
  advance(17, { ...neutral, held: ["fists"] });
  expect(g.phase).toBe("down");
  until(() => g.phase === "approach");
  for (let i = 0; i < 12 && g.hp; i++) {
    press("fists");
    advance(15);
  }
  expect(g.phase).toBe("out");
  expect(g.hp).toBe(0);
  const hp = p.defense.hp;
  advance(300);
  expect(p.defense.hp).toBe(hp);
});

test("a tap during Slip-Time becomes a counter without waiting for dodge recovery", () => {
  const { game, g, press, windup, advance } = duel();
  windup(1);
  press("dodge");
  expect(game.state.slow).toBe(21);
  press("fists");
  advance(27);
  expect(g.hits).toBe(1);
  expect(g.hp).toBe(110);
});

test("a directional dodge slides along the rooftop limit and cannot repeat while held", () => {
  const { game, p, advance } = duel();
  p.motion.x = 11.4;
  game.step([{ ...neutral, x: 1, pressed: ["dodge"] }]);
  advance(24, { ...neutral, held: ["dodge"] });
  expect(p.motion.x).toBeCloseTo(11.465);
  expect(p.defense.action).toBe("ready");
});
