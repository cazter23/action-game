import { expect, test } from "vitest";
import { createGame, createRng, HZ } from "../src/sim/game";
import { actions, neutral } from "../src/sim/input";

test("ten minutes of seeded action inputs replay identically across reset", () => {
  const game = createGame({ seed: 97 });
  function play() {
    const input = createRng(3);
    const checkpoints = [];
    let direction = 0;
    for (let tick = 0; tick < 600 * HZ; tick++) {
      const action = actions[Math.floor(input.next() * actions.length)];
      if (tick % 90 === 0) direction = input.next() * 2 * Math.PI;
      game.step([
        {
          ...neutral,
          x: Math.cos(direction),
          z: Math.sin(direction),
          pressed: action && tick % 11 === 0 ? [action] : [],
        },
      ]);
      if (tick % HZ === 0) checkpoints.push(game.snapshot());
    }
    return checkpoints;
  }
  const original = play();
  expect(game.state.tick).toBe(36_000);
  game.reset();
  expect(play()).toEqual(original);
});
