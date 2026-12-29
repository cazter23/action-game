import { expect, test } from "vitest";
import { createGame, createRng, type SimEvent } from "../src/sim/game";
import { gameConfig, restoreRuntimeConfig, snapshotRuntimeConfig } from "../src/sim/gameConfig";
import { consume, neutral } from "../src/sim/input";
import { dojo } from "../src/sim/stages";
import { getActiveWeapon, starter, WEAPONS } from "../src/sim/weapons";

test("starter slots resolve through the registry and reject missing selections", () => {
  const player = { loadout: structuredClone(starter) };
  expect(getActiveWeapon(player, "fists")).toBe(WEAPONS.bareFists);
  expect(getActiveWeapon(player, "blade")).toBe(WEAPONS.katana);
  expect(getActiveWeapon(player, "gun")).toBe(WEAPONS.dualPistols);
  player.loadout.active.gun = 1;
  expect(() => createGame(player)).toThrow("Invalid gun");
});

test("stage data round trips and each session owns its definitions", () => {
  expect(JSON.parse(JSON.stringify(dojo))).toEqual(dojo);
  const game = createGame();
  game.stage.rooms[0].props.length = 0;
  expect(createGame().stage.rooms[0].props).toHaveLength(4);
});

test("buffered taps are consumable once and expire on the seventh following tick", () => {
  const game = createGame();
  const player = game.state.players[0];
  if (!player) throw new Error("Missing player");
  game.step([{ ...neutral, pressed: ["finisher"] }]);
  expect(consume(player.input, "finisher")).toBe(true);
  expect(consume(player.input, "finisher")).toBe(false);
  game.step([{ ...neutral, pressed: ["finisher"] }]);
  for (let i = 0; i < 6; i++) game.step([]);
  expect(player.input.expires.finisher).toBe(9);
  game.step([]);
  expect(consume(player.input, "finisher")).toBe(false);
});

test("reset restores every snapshot key and emits one summary after the last tick", () => {
  const events: SimEvent[] = [];
  const game = createGame(
    { seed: 583, skills: ["doubleDodge"], modifiers: { chamberCapacity: 8 } },
    (e) => events.push(e),
  );
  const initial = game.snapshot();
  expect(Object.keys(initial).sort()).toEqual(Object.keys(game.state).sort());
  game.step([{ ...neutral, held: ["fists"], pressed: ["fists"] }]);
  game.state.rng.next();
  const player = game.state.players[0];
  if (!player) throw new Error("Missing player");
  expect(player.abilities.has("doubleDodge")).toBe(true);
  expect(player.stats.chamberCapacity).toBe(8);
  player.stats.chamberCapacity = 0;
  player.loadout.active.fists = 12;
  game.reset();
  expect(game.snapshot()).toEqual(initial);
  expect(events).toEqual([
    { type: "actionPressed", playerId: 0, tick: 1, action: "fists" },
    { type: "runEnded", summary: { stageId: "training", ticks: 1 } },
  ]);
});

test("runtime config snapshots do not alias live tuning", () => {
  const config = snapshotRuntimeConfig();
  try {
    const game = createGame();
    gameConfig.bufferTicks = 1;
    gameConfig.baseStats.parryTicks = 1;
    game.step([{ ...neutral, pressed: ["parry"] }]);
    const player = game.state.players[0];
    expect(player?.defense.action).toBe("parry");
    expect(player?.input.expires.parry).toBeUndefined();
    // A second press during recovery exercises the live one-tick buffer.
    game.step([]);
    game.step([{ ...neutral, pressed: ["parry"] }]);
    expect(player?.input.expires.parry).toBe(4);
    game.step([]);
    expect(player?.input.expires.parry).toBeUndefined();
    expect(config.baseStats.parryTicks).toBe(8);
  } finally {
    restoreRuntimeConfig(config);
  }
  expect(gameConfig).toEqual(config);
  expect(gameConfig.baseStats).not.toBe(config.baseStats);
});

test("seed and checkpoint reproduce the next random value", () => {
  const rng = createRng(602);
  expect(rng.next()).not.toBe(createRng(603).next());
  const checkpoint = rng.snapshot(),
    value = rng.next();
  rng.restore(checkpoint);
  expect(rng.next()).toBe(value);
});
