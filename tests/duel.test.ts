import { expect, test } from "vitest";
import { applyTargetReaction } from "../src/sim/combat";
import { strikeGrunt } from "../src/sim/enemies/grunt";
import { createGame, type SimEvent } from "../src/sim/game";
import { gameConfig } from "../src/sim/gameConfig";
import { type ActionInput, neutral } from "../src/sim/input";
import { selectTarget } from "../src/sim/targeting";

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

test("lethal blow emits kill flag, triggers KO hitstop, slow-mo and knockback flight", () => {
  const events: Extract<SimEvent, { type: "impact" }>[] = [];
  const game = createGame({ opponent: "grunt" }, (e) => {
    if (e.type === "impact") events.push(e);
  });
  const g = game.state.grunt;
  if (!g) throw new Error("Missing grunt");
  const p = game.state.players[0];
  if (!p) throw new Error("Missing player");
  g.hp = 5;
  p.motion.x = g.x;
  p.motion.z = g.z + 1.1;
  const startZ = g.z;
  game.step([{ ...neutral, pressed: ["fists"] }]);
  for (let i = 0; i < 5; i++) game.step([neutral]);
  expect(g.hp).toBe(0);
  expect(g.phase).toBe("out");
  expect(events.at(-1)?.kill).toBe(true);
  expect(game.state.hitstop).toBe(gameConfig.combat.killHitstop);
  expect(game.state.slow).toBe(gameConfig.combat.killSlowTicks);
  expect(g.vy).toBeGreaterThanOrEqual(gameConfig.combat.killLiftVy);
  for (let i = 0; i < 60; i++) game.step([neutral]);
  expect(Math.hypot(g.x - p.motion.x, g.z - startZ)).toBeGreaterThan(2);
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

test("grounded grunt swings miss an airborne player while still hitting when grounded", () => {
  const airborne = duel();
  airborne.windup(1);
  airborne.p.motion.y = 2;
  airborne.advance(1);
  expect(airborne.p.defense.hp).toBe(100);
  expect(airborne.g.phase).toBe("recover");

  const grounded = duel();
  grounded.windup(1);
  grounded.advance(1);
  expect(grounded.p.defense.hp).toBe(84);
  expect(grounded.g.phase).toBe("recover");
});

test("dodging high above a grounded grunt rush does not trigger Slip-Time", () => {
  const { game, p, g, windup, press, advance } = duel();
  windup(1);
  advance(1);
  windup(1);
  expect(g.rush).toBe(true);
  p.motion.y = 2;
  p.motion.vy = 4;
  press("dodge");
  expect(game.state.slow).toBe(0);
  expect(p.defense.perfect).toBe(false);
  expect(p.defense.resultTicks).toBe(0);
  expect(p.defense.result).not.toBe("perfect");
});

test("launched grunt stays suspended and targetable through mid-air stagger, then lands down", () => {
  const { game, p, g, advance } = duel();
  strikeGrunt(g, 10, "launch");
  applyTargetReaction(g, "launch");
  expect(g.phase).toBe("launched");
  const x0 = g.x;
  const z0 = g.z;

  advance(6);
  expect(g.y).toBeGreaterThan(0);
  expect(g.x).toBe(x0);
  expect(g.z).toBe(z0);
  expect(g.phase).toBe("launched");
  expect(selectTarget(game.state, p)).toBe("primary");

  strikeGrunt(g, 5, "stagger");
  applyTargetReaction(g, "stagger");
  expect(g.phase).toBe("launched");
  expect(g.juggleCount).toBe(1);

  for (let i = 0; i < 120 && g.y > 0; i++) advance(1);
  expect(g.y).toBe(0);
  expect(g.vy).toBe(0);
  expect(g.juggleTicks).toBe(0);
  expect(g.juggleCount).toBe(0);
  expect(g.phase).toBe("down");
  expect(g.duration).toBe(gameConfig.vertical.launchDownTicks);
  expect(g.timer).toBe(gameConfig.vertical.launchDownTicks - 1);
});

test("slam spikes an airborne grunt to slamDownTicks and downs a grounded grunt directly", () => {
  const air = duel();
  const v = gameConfig.vertical;
  strikeGrunt(air.g, 10, "launch");
  applyTargetReaction(air.g, "launch");
  air.advance(8);
  expect(air.g.y).toBeGreaterThan(0);

  strikeGrunt(air.g, 10, "slam");
  applyTargetReaction(air.g, "slam");
  expect(air.g.vy).toBe(v.slamVy);
  expect(air.g.juggleTicks).toBe(0);
  expect(air.g.slammed).toBe(true);
  expect(air.g.phase).toBe("launched");

  for (let i = 0; i < 60 && air.g.y > 0; i++) air.advance(1);
  expect(air.g.y).toBe(0);
  expect(air.g.slammed).toBe(false);
  expect(air.g.phase).toBe("down");
  expect(air.g.duration).toBe(v.slamDownTicks);
  expect(air.g.timer).toBe(v.slamDownTicks - 1);

  const ground = duel();
  strikeGrunt(ground.g, 10, "slam");
  applyTargetReaction(ground.g, "slam");
  expect(ground.g.y).toBe(0);
  expect(ground.g.vy).toBe(0);
  expect(ground.g.phase).toBe("down");
  expect(ground.g.timer).toBe(v.slamDownTicks);
});

test("reset restores mid-juggle and mid-slam state cleanly", () => {
  const { game, g, advance } = duel();
  const before = game.snapshot();
  strikeGrunt(g, 10, "launch");
  applyTargetReaction(g, "launch");
  advance(5);
  applyTargetReaction(g, "juggle");
  applyTargetReaction(g, "slam");
  expect(g.slammed).toBe(true);
  expect(g.juggleCount).toBe(1);
  expect(g.y).toBeGreaterThan(0);

  game.reset();
  expect(game.snapshot()).toEqual(before);
});

test("mid-air knockdown drops grunt into down on landing, and mid-air stagger clears slam flag", () => {
  const ko = duel();
  const v = gameConfig.vertical;
  strikeGrunt(ko.g, 10, "launch");
  applyTargetReaction(ko.g, "launch");
  ko.advance(6);
  expect(ko.g.y).toBeGreaterThan(0);

  strikeGrunt(ko.g, 10, "knockdown");
  applyTargetReaction(ko.g, "knockdown");
  expect(ko.g.phase).toBe("launched");
  expect(ko.g.juggleTicks).toBe(0);
  expect(ko.g.slammed).toBe(true);
  for (let i = 0; i < 120 && ko.g.y > 0; i++) ko.advance(1);
  expect(ko.g.phase).toBe("down");
  expect(ko.g.duration).toBe(v.slamDownTicks);

  const caught = duel();
  strikeGrunt(caught.g, 10, "launch");
  applyTargetReaction(caught.g, "launch");
  caught.advance(8);
  strikeGrunt(caught.g, 10, "slam");
  applyTargetReaction(caught.g, "slam");
  expect(caught.g.slammed).toBe(true);
  strikeGrunt(caught.g, 5, "stagger");
  applyTargetReaction(caught.g, "stagger");
  expect(caught.g.slammed).toBe(false);
  for (let i = 0; i < 120 && caught.g.y > 0; i++) caught.advance(1);
  expect(caught.g.phase).toBe("down");
  expect(caught.g.duration).toBe(v.launchDownTicks);
});

test.each(["parry", "dodge", "hurt"] as const)("combo continuity on %s", (action) => {
  const { p, windup, press, advance } = duel();
  windup(1);
  Object.assign(p.combat.combo, {
    hits: 1,
    groundSteps: 1,
    remaining: 3,
    lastSlot: "fists",
    target: "primary",
  });
  if (action === "hurt") advance(1);
  else press(action);
  expect(p.defense.result).toBe(action === "dodge" ? "perfect" : action);
  if (action === "hurt") {
    expect(p.combat.combo).toMatchObject({ hits: 0, remaining: 0, target: null });
  } else {
    expect(p.combat.combo.remaining).toBe(gameConfig.combat.chainTicks);
    advance(18);
    press("fists");
    advance(12);
    expect(p.combat.index).toBe(1);
    expect(p.combat.combo.hits).toBe(2);
  }
});
