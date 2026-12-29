import type { State } from "./game";

// The solo drill has one attack token. Keep its target selection here so a
// second opponent won't need its own attack permission rules.
export function attackTarget(state: State) {
  const player = state.players[0];
  if (!player?.defense.hp || !state.grunt?.hp) return;
  return player;
}
