import {
  activeTarget,
  type DefenseEvent,
  frozen,
  landTarget,
  stepDefense,
  stepGrunt,
  strikeGrunt,
  type TellEvent,
} from "./enemies/grunt";
import type { PlayerState, State } from "./game";
import { gameConfig } from "./gameConfig";
import { consume } from "./input";
import {
  angleDelta,
  capsuleHeight,
  type Motion,
  move,
  slide,
  stepVertical,
  verticalHitRange,
} from "./movement";
import type { RoomDef } from "./stages";
import {
  liveTargets,
  selectTarget,
  type Target,
  type TargetId,
  targetFor,
  updateLock,
} from "./targeting";
import {
  getActiveWeapon,
  type HitReaction,
  type HitShape,
  isMeleeWeapon,
  type MeleeSlot,
  type MeleeWeapon,
  meleeSlots,
} from "./weapons";

export type Impact = {
  type: "impact";
  tick: number;
  playerId: number;
  x: number;
  y: number;
  z: number;
  heavy: boolean;
  brokeGuard: boolean;
  move: string;
  slot: MeleeSlot;
  reaction: HitReaction;
  force: number;
  side: number;
  dx: number;
  dz: number;
};

export type CombatEvent =
  | TellEvent
  | DefenseEvent
  | Impact
  | {
      type: "swing";
      playerId: number;
      heavy: boolean;
      tick: number;
      slot: MeleeSlot;
      move: string;
    };

export function spawnCombat() {
  return {
    phase: "idle" as "idle" | "startup" | "recovery",
    slot: "fists" as MeleeSlot,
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

function activeMelee(player: PlayerState, slot: MeleeSlot = player.combat.slot): MeleeWeapon {
  const weapon = getActiveWeapon(player, slot);
  if (!isMeleeWeapon(weapon)) throw new Error(`Weapon in slot "${slot}" is not melee`);
  return weapon;
}

export function collectHits(
  body: Motion,
  yaw: number,
  shape: HitShape,
  targets: readonly Target[],
  primary: Target,
): Target[] {
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  if (shape.kind === "capsule") {
    if (!targets.includes(primary) || Math.abs(primary.y - body.y) >= verticalHitRange) return [];
    const dx = primary.x - body.x;
    const dz = primary.z - body.z;
    const along = Math.max(0, Math.min(Math.max(0, shape.reach - shape.radius), dx * fx + dz * fz));
    return Math.hypot(dx - fx * along, dz - fz * along) <= shape.radius ? [primary] : [];
  }
  const minDot = Math.cos(shape.halfAngle);
  const hits: { target: Target; gap: number }[] = [];
  for (const target of targets) {
    if (Math.abs(target.y - body.y) >= verticalHitRange) continue;
    const dx = target.x - body.x;
    const dz = target.z - body.z;
    const gap = Math.hypot(dx, dz);
    if (gap > shape.reach) continue;
    if (gap <= 0.65 || (dx * fx + dz * fz) / gap >= minDot) hits.push({ target, gap });
  }
  hits.sort((a, b) => a.gap - b.gap || (a.target === primary ? -1 : b.target === primary ? 1 : 0));
  return hits.map((entry) => entry.target);
}

function begin(state: State, player: PlayerState, slot: MeleeSlot) {
  const { motion: body, combat: c } = player;
  const current = c.intent;
  const weapon = activeMelee(player, slot);
  c.index = c.chainLeft && c.slot === slot ? (c.index + 1) % weapon.chain.length : 0;
  c.slot = slot;
  c.phase = "startup";
  c.frame = 0;
  c.hit = c.heavy = c.released = c.swung = false;
  c.chainLeft = 0;
  const picked = body.locked
    ? player.focus
    : selectTarget(state, player, false, current, weapon.range);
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
  const weapon = activeMelee(player);
  // Charge the hand that started the windup, even midway through a chain.
  const light = weapon.chain[player.combat.index] ?? weapon.chain[0];
  return player.combat.heavy ? { ...weapon.heavy, side: light.side } : light;
}

export function applyTargetReaction(
  target: Target,
  reaction: HitReaction,
  liftVy?: number,
  hangTicks?: number,
) {
  const v = gameConfig.vertical;
  if (reaction === "launch") {
    target.vy = liftVy ?? v.launchVy;
    target.juggleTicks = hangTicks ?? v.juggleTicks;
    target.juggleCount = 0;
    target.slammed = false;
  } else if (reaction === "juggle") {
    if (target.y > 0 || target.vy > 0) {
      const scale = Math.max(0.55, 1 - target.juggleCount * 0.12);
      target.vy = Math.max(target.vy, (liftVy ?? v.juggleVy) * scale);
      target.juggleTicks = hangTicks ?? v.juggleTicks;
      target.juggleCount++;
      target.slammed = false;
    }
  } else if (reaction === "slam") {
    if (target.y > 0 || target.vy > 0) {
      target.vy = liftVy ?? v.slamVy;
      target.juggleTicks = 0;
      target.slammed = true;
    }
  } else if (reaction === "knockdown" && (target.y > 0 || target.vy > 0)) {
    target.juggleTicks = 0;
    target.slammed = true;
  } else if (reaction === "stagger" && (target.y > 0 || target.vy > 0)) {
    const scale = Math.max(0.5, 1 - target.juggleCount * 0.15);
    target.vy = Math.max(target.vy, v.juggleVy * 0.7 * scale);
    target.juggleTicks = Math.max(target.juggleTicks, Math.round(v.juggleTicks * 0.65));
    target.juggleCount++;
    target.slammed = false;
  }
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
  const weapon = activeMelee(player);
  const target = targetFor(state, c.target);
  c.frame++;
  if (!current.held.includes(c.slot)) c.released = true;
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
    emit({
      type: "swing",
      playerId: player.id,
      tick: state.tick,
      heavy: c.heavy,
      slot: c.slot,
      move: move.name,
    });
  }
  if (c.frame < move.startup || (!c.heavy && !c.released)) return;
  c.phase = "recovery";
  c.frame = 0;
  // One active frame. Collect all valid targets in the move's hit shape.
  const hits = collectHits(body, c.yaw, move.hitShape, liveTargets(state), target).filter(
    (hit) =>
      !(hit === state.grunt && (state.grunt.phase === "down" || state.grunt.phase === "out")),
  );
  if (!hits.length) return;
  c.hit = true;
  c.chainLeft = c.heavy ? 0 : gameConfig.fists.chainTicks;
  state.hitstop = move.stop;
  for (const hit of hits) {
    const grunt = hit === state.grunt ? state.grunt : null;
    if (grunt) strikeGrunt(grunt, move.damage, move.reaction);
    applyTargetReaction(hit, move.reaction, move.liftVy, move.airHangTicks);
    hit.hits++;
    const brokeGuard = !grunt && !!move.guardBreak && !hit.guardDown;
    if (!grunt && move.guardBreak) hit.guardDown = gameConfig.fists.guardTicks;
    hit.twist = move.side * ("arc" in move ? 0.95 : 0.22 * move.force);
    hit.recoilDuration = Math.round(14 * move.force);
    hit.recoil = hit.recoilDuration;
    hit.pushTicks = move.pushTicks ?? (c.heavy ? 24 : 8);
    let dx = x,
      dz = z;
    if (move.hitShape.kind === "arc") {
      const tx = hit.x - body.x,
        tz = hit.z - body.z;
      const dist = Math.hypot(tx, tz);
      if (dist >= 0.001) {
        dx = tx / dist;
        dz = tz / dist;
      }
    }
    // Velocities in metres per tick, linearly damped to exactly the move distance.
    const push = move.push * (!c.heavy && hit.guardDown ? 1.5 : 1);
    hit.vx = (dx * 2 * push) / (hit.pushTicks + 1);
    hit.vz = (dz * 2 * push) / (hit.pushTicks + 1);
    emit({
      type: "impact",
      tick: state.tick,
      playerId: player.id,
      x: hit.x - dx * 0.3,
      y: hit.y,
      z: hit.z - dz * 0.3,
      heavy: c.heavy,
      brokeGuard,
      move: move.name,
      slot: c.slot,
      reaction: move.reaction,
      force: move.force,
      side: move.side,
      dx,
      dz,
    });
  }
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
  const targets = liveTargets(state);
  for (const target of targets) {
    const wasAirborne = target.y > 0 || target.vy > 0;
    const gravity =
      target.juggleTicks > 0 ? gameConfig.vertical.juggleGravity : gameConfig.vertical.gravity;
    if (target.juggleTicks > 0) target.juggleTicks--;
    const grounded = stepVertical(target, dt, gravity);
    if (wasAirborne && grounded) landTarget(state, target);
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
    stepVertical(body, dt);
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
      if (c.phase === "idle" || link) {
        for (const slot of meleeSlots) {
          if (isMeleeWeapon(getActiveWeapon(player, slot)) && consume(input, slot)) {
            begin(state, player, slot);
            break;
          }
        }
      }
      if (c.phase === "idle") move(body, input.current, room, dt, targetFor(state, player.focus));
      else if (c.phase === "startup") attack(state, player, room, emit);
    }
  }
  stepGrunt(state, room, emit);
  // Keep the optional training bag from occupying the opponent's space.
  if (state.extra) {
    const primary = activeTarget(state);
    if (Math.abs(state.extra.y - primary.y) < capsuleHeight) {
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
  }
  for (const player of state.players) {
    const body = player.motion;
    if (!player.defense.hp || state.grunt?.hp === 0) body.locked = false;
    for (const target of targets) {
      const x = body.x - target.x,
        z = body.z - target.z;
      const gap = Math.hypot(x, z);
      if (gap < 0.78 && gap > 0 && Math.abs(body.y - target.y) < capsuleHeight)
        slide(body, room, x * (0.78 / gap - 1), z * (0.78 / gap - 1));
      if (target !== state.grunt) target.yaw = Math.atan2(x, z);
    }
  }
}
