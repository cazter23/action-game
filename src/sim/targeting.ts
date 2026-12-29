import type { PlayerState, State } from "./game";
import { gameConfig } from "./gameConfig";
import { consume } from "./input";
import { getActiveWeapon } from "./weapons";

export type TargetId = "primary" | "extra";
export type Target = State["dummy"] | NonNullable<State["grunt"]>;
export function activeTarget(state: State) {
  return state.grunt ?? state.dummy;
}
export function liveTargets(state: State): Target[] {
  return state.extra ? [activeTarget(state), state.extra] : [activeTarget(state)];
}
export function targetFor(state: State, id: TargetId) {
  return id === "extra" && state.extra ? state.extra : (state.grunt ?? state.dummy);
}
function distance(state: State, p: PlayerState, id: TargetId) {
  const target = targetFor(state, id);
  return Math.hypot(target.x - p.motion.x, target.z - p.motion.z);
}
function valid(state: State, id: TargetId) {
  return id === "extra" ? !!state.extra : !state.grunt || state.grunt.hp > 0;
}

// A direction is explicit intent. With no direction, prioritize nearby
// attackers even behind the player, then distance and facing.
export function selectTarget(
  state: State,
  p: PlayerState,
  locking = false,
  direction: { x: number; z: number } = p.input.current,
  range: number = getActiveWeapon(p, "fists").range,
): TargetId | null {
  const body = p.motion;
  const { x, z } = direction;
  const length = Math.hypot(x, z);
  const directed = length > 0.1;
  let best: TargetId | null = null,
    score = -Infinity;
  for (const id of ["primary", "extra"] as const) {
    if (!valid(state, id)) continue;
    const target = targetFor(state, id);
    if (!locking && target === state.grunt && state.grunt.phase === "down") continue;
    const gap = distance(state, p, id);
    if (!locking && !directed && id === p.combat.combo.target && gap <= range) return id;
    const dx = target.x - body.x,
      dz = target.z - body.z;
    const dot =
      (directed ? (dx * x + dz * z) / length : -dx * Math.sin(body.yaw) - dz * Math.cos(body.yaw)) /
      Math.max(gap, 0.001);
    const threat = target === state.grunt && state.grunt.phase === "windup";
    if (gap > (locking ? gameConfig.lockRange : directed || threat ? range : 3.5)) continue;
    if (!locking && (directed ? dot < 0.56 : dot < 0.26 && !threat && gap > 1.55)) continue;
    const value = dot * (directed ? 4 : 1) - gap * 0.4 + (threat ? (directed ? 0.4 : 3) : 0);
    if (value > score) {
      score = value;
      best = id;
    }
  }
  return best;
}
export function updateLock(state: State, p: PlayerState) {
  const body = p.motion;
  if (!body.locked && p.input.current.held.includes("focus")) {
    const id = selectTarget(state, p, true);
    if (id) {
      p.focus = id;
      body.locked = true;
    }
  }
  if (consume(p.input, "cycle") && body.locked) {
    const next = p.focus === "primary" ? "extra" : "primary";
    if (valid(state, next) && distance(state, p, next) <= gameConfig.lockRange) p.focus = next;
  }
  if (body.locked && (!valid(state, p.focus) || distance(state, p, p.focus) > gameConfig.lockRange))
    body.locked = false;
}
