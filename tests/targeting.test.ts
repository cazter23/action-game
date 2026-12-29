import { expect, test } from "vitest";
import { createGame } from "../src/sim/game";
import { neutral } from "../src/sim/input";
import { selectTarget } from "../src/sim/targeting";

const focus = { ...neutral, held: ["focus"] as const };
function setup(grunt = false) {
  const game = createGame({ extra: true, opponent: grunt ? "grunt" : "dummy" });
  const p = game.state.players[0],
    extra = game.state.extra;
  if (!p || !extra) throw new Error("Missing pair");
  function wait(n: number, locked = false) {
    for (let i = 0; i < n; i++) game.step(locked ? [focus] : []);
  }
  return { game, p, extra, wait };
}

test("soft aim follows a direction, then can redirect the next link", () => {
  const { game, p, extra, wait } = setup();
  expect(selectTarget(game.state, p)).toBe("primary");
  game.step([{ ...neutral, x: -1, z: -0.66, pressed: ["fists"] }]);
  wait(5);
  expect(extra.hits).toBe(1);
  expect(game.state.dummy.hits).toBe(0);
  wait(game.state.hitstop + 2);
  game.step([{ ...neutral, x: 1, z: -0.7, pressed: ["fists"] }]);
  wait(5);
  expect(game.state.dummy.hits).toBe(1);
  expect(p.motion.locked).toBe(false);
});

test("manual selection wins over direction, switching mid-punch cannot redirect it", () => {
  const { game, p, extra, wait } = setup();
  game.step([{ ...focus, pressed: ["focus"] }]);
  game.step([{ ...focus, pressed: ["cycle"] }]);
  expect(p.focus).toBe("extra");
  game.step([{ ...focus, z: -1, pressed: ["fists"] }]);
  game.step([{ ...focus, pressed: ["cycle"] }]);
  wait(4, true);
  expect(p.focus).toBe("primary");
  expect(extra.hits).toBe(1);
  expect(game.state.dummy.hits).toBe(0);
});

test("an imminent attack behind the player takes priority, including parry while locked elsewhere", () => {
  const { game, p, wait, extra } = setup(true);
  const g = game.state.grunt;
  if (!g) throw new Error("Missing Grunt");
  wait(36);
  extra.x = 1;
  extra.z = 3;
  p.motion.yaw = -Math.PI / 2;
  expect(selectTarget(game.state, p)).toBe("primary");
  game.step([{ ...focus, x: 1, pressed: ["focus"] }]);
  expect(p.focus).toBe("extra");
  wait(g.timer - 5, true);
  game.step([{ ...focus, pressed: ["parry"] }]);
  wait(4, true);
  expect(p.defense.result).toBe("parry");
  expect(p.defense.hp).toBe(100);
  expect(p.focus).toBe("extra");
});

test("defeating a locked opponent clears focus on the impact tick", () => {
  const { game, p, wait } = setup(true);
  if (!game.state.grunt) throw new Error("Missing Grunt");
  game.state.grunt.hp = 1;
  game.step([{ ...focus, pressed: ["focus", "fists"] }]);
  expect(p.motion.locked).toBe(true);
  wait(5, true);
  expect(game.state.grunt.hp).toBe(0);
  expect(p.motion.locked).toBe(false);
});

test("a directional tap in hitstop preserves the requested switch on release", () => {
  const { game, extra, wait } = setup();
  game.step([{ ...neutral, pressed: ["fists"] }]);
  wait(5);
  expect(game.state.hitstop).toBe(7);
  game.step([{ ...neutral, x: -1, pressed: ["fists"] }]);
  wait(12);
  expect(extra.hits).toBe(1);
  expect(game.state.dummy.hits).toBe(1);
});

test("parry cancels light recovery on the first tick after hitstop", () => {
  const { game, p, wait } = setup();
  game.step([{ ...neutral, pressed: ["fists"] }]);
  wait(5);
  game.step([{ ...neutral, pressed: ["parry"] }]);
  wait(game.state.hitstop + 1);
  expect(p.defense.action).toBe("parry");
  expect(p.combat.phase).toBe("idle");
});

test("focus needs a hold and releases during hitstop without a buffered relock", () => {
  const { game, p, wait } = setup();
  game.step([{ ...neutral, pressed: ["focus"] }]);
  expect(p.motion.locked).toBe(false);
  game.step([{ ...focus, pressed: ["focus", "fists"] }]);
  wait(5, true);
  expect(game.state.hitstop).toBe(7);
  expect(p.motion.locked).toBe(true);
  game.step([{ ...focus, pressed: ["cycle"] }]);
  game.step([]);
  expect(p.motion.locked).toBe(false);
  wait(game.state.hitstop + 2);
  expect(p.motion.locked).toBe(false);
  game.step([focus]);
  expect(p.motion.locked).toBe(true);
  expect(p.focus).toBe("primary");
  game.step([]);
  expect(p.motion.locked).toBe(false);
});

test("neutral shots and melee follow a hit within weapon range, direction overrides it", () => {
  const { game, p, extra, wait } = setup();
  const dummy = game.state.dummy;
  game.step([{ ...neutral, x: -1, z: -0.66, pressed: ["fists"] }]);
  wait(5);
  expect(p.combat.combo.target).toBe("extra");
  extra.x = p.motion.x - 5;
  extra.z = p.motion.z;
  dummy.x = p.motion.x;
  dummy.z = p.motion.z - 2;
  p.motion.yaw = 0;
  expect(selectTarget(game.state, p)).toBe("extra");
  expect(selectTarget(game.state, p, false, neutral, 3.8)).toBe("primary");
  game.step([{ ...neutral, pressed: ["gun"] }]);
  wait(game.state.hitstop + 3);
  expect(extra.hits).toBe(2);
  game.step([{ ...neutral, z: -1, pressed: ["fists"] }]);
  wait(game.state.hitstop + 6);
  expect(dummy.hits).toBe(1);
  expect(p.combat.combo.target).toBe("primary");
});
