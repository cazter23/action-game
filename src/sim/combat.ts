import {
  activeTarget,
  type DefenseEvent,
  frozen,
  stepDefense,
  stepGrunt,
  strikeGrunt,
  type TellEvent,
} from "./enemies/grunt";
import type { PlayerState, State } from "./game";
import { gameConfig } from "./gameConfig";
import { consume } from "./input";
import { angleDelta, move, slide } from "./movement";
import type { RoomDef } from "./stages";
import { selectTarget, type TargetId, targetFor, updateLock } from "./targeting";
import { getActiveWeapon } from "./weapons";

export type Impact = {
  type: "impact";
  tick: number;
  playerId: number;
  x: number;
  z: number;
  heavy: boolean;
  brokeGuard: boolean;
  move: string;
  force: number;
  side: number;
  dx: number;
  dz: number;
};

export type CombatEvent =
  | TellEvent
  | DefenseEvent
  | Impact
  | { type: "swing"; playerId: number; heavy: boolean; tick: number };

export function spawnCombat() {
  return {
    phase: "idle" as "idle" | "startup" | "recovery",
    frame: 0,
    index: 0,
    chainLeft: 0,
    heavy: false,
    released: false,
    swung: false,
    yaw: 0,
    travel: 0,
    tracking: false,
    intent: { x: 0, z: 0 },
    target: "primary" as TargetId,
    hit: false,
  };
}

function begin(state: State, player: PlayerState) {
  const { motion: body, combat: c } = player;
  const current = c.intent;
  const weapon = getActiveWeapon(player, "fists");
  c.index = c.chainLeft ? (c.index + 1) % weapon.chain.length : 0;
  c.phase = "startup";
  c.frame = 0;
  c.hit = c.heavy = c.released = c.swung = false;
  c.chainLeft = 0;
  const picked = body.locked ? player.focus : selectTarget(state, player, false, current);
  c.target = picked ?? "primary";
  const target = targetFor(state, c.target);
  const x = target.x - body.x,
    z = target.z - body.z;
  const gap = Math.hypot(x, z);
  const directed = Math.hypot(current.x, current.z) > 0.1;
  const intent = directed ? Math.atan2(-current.x, -current.z) : body.yaw;
  const aim = Math.atan2(-x, -z);
  const acquire = picked !== null && gap <= weapon.range;
  c.tracking = acquire;
  c.yaw = acquire ? aim : intent;
  c.travel = 0.24;
  body.vx = body.vz = 0;
}

export function strike(player: PlayerState) {
  const weapon = getActiveWeapon(player, "fists");
  // Charge the hand that started the windup, even midway through a chain.
  const light = weapon.chain[player.combat.index] ?? weapon.chain[0];
  return player.combat.heavy ? { ...weapon.heavy, side: light.side } : light;
}

function attack(
  state: State,
  player: PlayerState,
  room: RoomDef,
  emit: (event: CombatEvent) => void,
) {
  const {
    motion: body,
    combat: c,
    input: { current },
  } = player;
  const weapon = getActiveWeapon(player, "fists");
  const target = targetFor(state, c.target);
  c.frame++;
  if (!current.held.includes("fists")) c.released = true;
  if (!c.released && c.frame >= weapon.hold) c.heavy = true;
  const light = weapon.chain[c.index] ?? weapon.chain[0];
  const t = Math.min(1, c.frame / light.startup);
  const prev = (c.frame - 1) / light.startup;
  // Follow lateral footwork until the swing begins. A whiff never acquires
  // a new target and the final three ticks always keep their committed aim.
  if (c.tracking && !c.swung) {
    const aim = Math.atan2(body.x - target.x, body.z - target.z);
    c.yaw += Math.max(-0.12, Math.min(0.12, angleDelta(c.yaw, aim)));
  }
  const gap = Math.hypot(target.x - body.x, target.z - body.z);
  const remaining = c.tracking ? Math.max(0, gap - weapon.standOff) : c.travel;
  const step = prev < 1 ? Math.min(remaining * (1 - ((1 - t) / (1 - prev)) ** 2), 1.6) : 0;
  if (!c.tracking) c.travel -= step;
  const x = -Math.sin(c.yaw),
    z = -Math.cos(c.yaw);
  body.yaw += angleDelta(body.yaw, c.yaw) / Math.max(1, 4 - c.frame);
  slide(body, room, x * step, z * step);
  const move = strike(player);
  if (!c.swung && (c.released || c.heavy) && c.frame >= move.startup - 3) {
    c.swung = true;
    emit({ type: "swing", playerId: player.id, tick: state.tick, heavy: c.heavy });
  }
  if (c.frame < move.startup || (!c.heavy && !c.released)) return;
  c.phase = "recovery";
  c.frame = 0;
  // One active frame. Check the capsule from shoulder to knuckles after sliding.
  const dx = target.x - body.x,
    dz = target.z - body.z;
  const along = Math.max(0, Math.min(weapon.reach - 0.44, dx * x + dz * z));
  if (Math.hypot(dx - x * along, dz - z * along) > 0.44) return;
  const grunt = target === state.grunt ? state.grunt : null;
  if (grunt?.phase === "down") return;
  if (grunt) strikeGrunt(grunt, move.damage, c.heavy);
  c.hit = true;
  c.chainLeft = c.heavy ? 0 : gameConfig.fists.chainTicks;
  state.hitstop = move.stop;
  target.hits++;
  const brokeGuard = !grunt && c.heavy && !target.guardDown;
  if (!grunt && c.heavy) target.guardDown = gameConfig.fists.guardTicks;
  target.twist = move.side * ("arc" in move ? 0.95 : 0.22 * move.force);
  target.recoilDuration = Math.round(14 * move.force);
  target.recoil = target.recoilDuration;
  target.pushTicks = c.heavy ? 24 : 8;
  // Velocities in metres per tick, linearly damped to exactly the move distance.
  const push = move.push * (!c.heavy && target.guardDown ? 1.5 : 1);
  target.vx = (x * 2 * push) / (target.pushTicks + 1);
  target.vz = (z * 2 * push) / (target.pushTicks + 1);
  emit({
    type: "impact",
    tick: state.tick,
    playerId: player.id,
    x: target.x - x * 0.3,
    z: target.z - z * 0.3,
    heavy: c.heavy,
    brokeGuard,
    move: move.name,
    force: move.force,
    side: move.side,
    dx: x,
    dz: z,
  });
}

export function stepCombat(
  state: State,
  room: RoomDef,
  emit: (event: CombatEvent) => void,
  dt: number,
) {
  if (state.hitstop > 0) {
    state.hitstop--;
    return;
  }
  if (state.slow > 0) {
    const skip = frozen(state);
    state.slow--;
    if (skip) return;
  }
  const targets = state.extra ? [activeTarget(state), state.extra] : [activeTarget(state)];
  for (const target of targets) {
    if (target.guardDown) target.guardDown--;
    if (target.recoil) target.recoil--;
    if (target.pushTicks) {
      slide(target, room, target.vx, target.vz);
      const damping = 1 - 1 / target.pushTicks--;
      target.vx *= damping;
      target.vz *= damping;
    }
  }
  for (const player of state.players) {
    const { combat: c, motion: body, input } = player;
    if (state.grunt?.phase === "out") {
      if (c.phase === "recovery" && ++c.frame >= strike(player).recovery) c.phase = "idle";
      continue;
    }
    if (player.defense.action === "out") continue;
    updateLock(state, player);
    if (!stepDefense(state, player, room)) {
      if (c.chainLeft) c.chainLeft--;
      if (c.phase === "recovery" && ++c.frame >= strike(player).recovery) c.phase = "idle";
      const link =
        c.phase === "recovery" &&
        c.hit &&
        !c.heavy &&
        c.frame + strike(player).stop >= gameConfig.fists.linkFromImpact;
      if ((c.phase === "idle" || link) && consume(input, "fists")) begin(state, player);
      if (c.phase === "idle") move(body, input.current, room, dt, targetFor(state, player.focus));
      else if (c.phase === "startup") attack(state, player, room, emit);
    }
  }
  stepGrunt(state, room, emit);
  // Keep the optional training bag from occupying the opponent's space.
  if (state.extra) {
    const primary = activeTarget(state);
    const x = state.extra.x - primary.x,
      z = state.extra.z - primary.z;
    const gap = Math.hypot(x, z);
    if (gap < 0.88) {
      const nx = gap ? x / gap : 1,
        nz = gap ? z / gap : 0;
      slide(state.extra, room, nx * (0.88 - gap), nz * (0.88 - gap));
      const left = 0.88 - Math.hypot(state.extra.x - primary.x, state.extra.z - primary.z);
      if (left > 0) slide(primary, room, -nx * left, -nz * left);
    }
  }
  for (const player of state.players) {
    const body = player.motion;
    if (!player.defense.hp || state.grunt?.hp === 0) body.locked = false;
    for (const target of targets) {
      const x = body.x - target.x,
        z = body.z - target.z;
      const gap = Math.hypot(x, z);
      if (gap < 0.78 && gap > 0) slide(body, room, x * (0.78 / gap - 1), z * (0.78 / gap - 1));
      if (target !== state.grunt) target.yaw = Math.atan2(x, z);
    }
  }
}
