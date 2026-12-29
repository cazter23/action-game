import type { PlayerState, State } from "./game";
import { gameConfig } from "./gameConfig";
import type { Target, TargetId } from "./targeting";
import type { WeaponSlot } from "./weapons";

export function spawnCombo() {
  return {
    hits: 0,
    remaining: 0,
    groundSteps: 0,
    lastSlot: null as WeaponSlot | null,
    target: null as TargetId | null,
  };
}

export function resetCombo(player: PlayerState) {
  player.combat.combo = spawnCombo();
}

export function refreshCombo(player: PlayerState) {
  const combo = player.combat.combo;
  if (combo.hits) combo.remaining = gameConfig.combat.chainTicks;
}

// Count a cleave or split burst once, keeping the intended victim when possible.
export function recordHit(state: State, player: PlayerState, slot: WeaponSlot, target: Target) {
  if (state.grunt?.phase === "out") {
    resetCombo(player);
    return;
  }
  const c = player.combat;
  const combo = c.combo;
  combo.hits++;
  combo.lastSlot = slot;
  combo.target = target === state.extra ? "extra" : "primary";
  if (slot !== "gun") combo.groundSteps = c.heavy || c.air ? 0 : combo.groundSteps + 1;
  refreshCombo(player);
}
