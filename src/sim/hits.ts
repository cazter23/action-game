import { recordHit } from "./combo";
import { strikeGrunt } from "./enemies/grunt";
import type { PlayerState, State } from "./game";
import { gameConfig } from "./gameConfig";
import { type Motion, verticalHitRange } from "./movement";
import { type Target, targetFor } from "./targeting";
import type { GunShot, HitFeel, HitReaction, HitShape, MeleeMove, WeaponSlot } from "./weapons";

export type Impact = {
  type: "impact";
  tick: number;
  playerId: number;
  x: number;
  y: number;
  z: number;
  heavy: boolean;
  brokeGuard: boolean;
  bounced?: boolean;
  kill?: boolean;
  interrupt?: boolean;
  move: string;
  slot: WeaponSlot;
  feel: HitFeel;
  reaction: HitReaction;
  force: number;
  side: number;
  dx: number;
  dz: number;
};

export type BounceEvent = { type: "bounce"; tick: number; x: number; z: number };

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
    if (shape.halfAngle >= Math.PI || gap <= 0.65 || (dx * fx + dz * fz) / gap >= minDot)
      hits.push({ target, gap });
  }
  hits.sort((a, b) => a.gap - b.gap || (a.target === primary ? -1 : b.target === primary ? 1 : 0));
  return hits.map((entry) => entry.target);
}

export function applyTargetReaction(
  target: Target,
  reaction: HitReaction,
  liftVy?: number,
  hangTicks?: number,
  anchorY?: number,
) {
  const v = gameConfig.vertical;
  if (reaction === "launch") {
    target.vy = liftVy ?? v.launchVy;
    target.juggleTicks = hangTicks ?? v.juggleTicks;
    target.juggleCount = 0;
    target.slammed = false;
    target.launched = true;
  } else if (reaction === "juggle") {
    if (target.y > 0 || target.vy > 0) {
      const scale = Math.max(0.55, 1 - target.juggleCount * 0.12);
      const baseVy = (liftVy ?? v.juggleVy) * scale;
      if (anchorY !== undefined) {
        const bias = Math.max(-1.6, Math.min(2.2, (anchorY - target.y) * 3.0));
        target.vy = Math.max(2.0, baseVy + bias);
      } else {
        target.vy = Math.max(target.vy, baseVy);
      }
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

export function applyHits(
  state: State,
  player: PlayerState,
  move: MeleeMove,
  hits: readonly Target[],
  emit: (event: Impact | BounceEvent) => void,
  fallbackX: number,
  fallbackZ: number,
  feel: HitFeel,
  bounce = false,
) {
  const { motion: body, combat: c } = player;
  c.hit = true;
  state.hitstop = move.stop;
  if (hits.length) {
    const cap = player.stats.chamberCapacity;
    if (player.gun.chamber < cap) {
      player.gun.chamber = Math.min(cap, player.gun.chamber + gameConfig.gun.meleeRefill);
      player.gun.refillTicks = 12;
    }
    player.gun.passiveTicks = 0;
  }
  const anchorY = body.y > 0.1 ? body.y : undefined;
  for (const hit of hits) {
    const grunt = hit === state.grunt ? state.grunt : null;
    const killed = !!grunt && grunt.hp > 0 && grunt.hp <= move.damage;
    const willBounce = bounce && !hit.bounced && (!grunt || grunt.hp > move.damage);
    if (grunt) strikeGrunt(grunt, move.damage, willBounce ? "launch" : move.reaction);
    if (killed) {
      const cfg = gameConfig.combat;
      state.hitstop = Math.max(state.hitstop, cfg.killHitstop);
      state.slow = Math.max(state.slow, cfg.killSlowTicks);
      if (move.reaction === "slam") {
        applyTargetReaction(hit, "slam", move.liftVy, move.airHangTicks, anchorY);
        hit.slammed = true;
      } else {
        hit.vy = Math.max(hit.vy, hit.y > 0.05 ? 3.2 : cfg.killLiftVy);
        hit.juggleTicks = 0;
        hit.slammed = true;
      }
    } else if (willBounce) {
      hit.bounced = true;
      hit.launched = true;
      hit.slammed = false;
      hit.vy = gameConfig.vertical.bounceVy;
      hit.juggleTicks = 20;
      hit.juggleCount = 0;
      emit({ type: "bounce", tick: state.tick, x: hit.x, z: hit.z });
    } else {
      applyTargetReaction(hit, move.reaction, move.liftVy, move.airHangTicks, anchorY);
      if (bounce && hit.y === 0) hit.bounced = false;
    }
    hit.hits++;
    const brokeGuard = !grunt && !!move.guardBreak && !hit.guardDown;
    if (!grunt && move.guardBreak) hit.guardDown = gameConfig.combat.guardTicks;
    hit.twist = move.side * (killed ? 1.15 : "arc" in move ? 0.95 : 0.22 * move.force);
    hit.recoilDuration = Math.round(14 * Math.max(move.force, killed ? 1.55 : 0));
    hit.recoil = hit.recoilDuration;
    hit.pushTicks = Math.max(move.pushTicks ?? (c.heavy ? 24 : 8), killed ? 26 : 0);
    let dx = fallbackX,
      dz = fallbackZ;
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
    const basePush = move.push * (!c.heavy && hit.guardDown ? 1.5 : 1);
    const push = killed
      ? Math.max(basePush, move.reaction === "slam" ? 2.0 : gameConfig.combat.killPush)
      : basePush;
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
      bounced: willBounce,
      ...(killed ? { kill: true } : {}),
      move: move.name,
      slot: c.slot,
      feel,
      reaction: move.reaction,
      force: killed ? Math.max(move.force, 1.55) : move.force,
      side: move.side,
      dx,
      dz,
    });
  }
  const preferred = targetFor(state, c.target);
  const primary = hits.includes(preferred) ? preferred : hits[0];
  if (primary) recordHit(state, player, c.slot, primary);
}

export function applyGunHit(
  state: State,
  player: PlayerState,
  shot: GunShot,
  hit: Target,
  emit: (event: Impact) => void,
  dx: number,
  dz: number,
  feel: HitFeel,
  side: -1 | 1,
  heavy: boolean,
) {
  const body = player.motion;
  const grunt = hit === state.grunt ? state.grunt : null;
  const killed = !!grunt && grunt.hp > 0 && grunt.hp <= shot.damage;
  const interrupted =
    !!grunt && !killed && grunt.phase === "windup" && !grunt.rush && !!shot.interruptCyan;
  if (grunt) {
    strikeGrunt(grunt, shot.damage, shot.reaction);
    if (interrupted && grunt.phase === "stagger") {
      grunt.timer = grunt.duration = Math.max(grunt.timer, 22);
    }
  }
  if (killed) {
    const cfg = gameConfig.combat;
    state.hitstop = Math.max(state.hitstop, cfg.killHitstop);
    state.slow = Math.max(state.slow, cfg.killSlowTicks);
    hit.vy = Math.max(hit.vy, hit.y > 0.05 ? 3.2 : cfg.killLiftVy);
    hit.juggleTicks = 0;
    hit.slammed = true;
  } else {
    state.hitstop = Math.max(state.hitstop, shot.stop);
    const anchorY = body.y > 0.1 ? body.y : undefined;
    applyTargetReaction(hit, shot.reaction, shot.liftVy, shot.airHangTicks, anchorY);
  }
  hit.hits++;
  const guarded = !grunt && !hit.guardDown && hit.y === 0;
  hit.twist = side * (killed ? 1.15 : heavy ? 0.55 : 0.2);
  hit.recoilDuration = Math.round(12 * Math.max(shot.force, killed ? 1.55 : 0));
  hit.recoil = hit.recoilDuration;
  hit.pushTicks = Math.max(shot.pushTicks ?? (heavy ? 16 : 6), killed ? 26 : 0);
  const basePush = shot.push * (guarded ? 0.25 : 1);
  const push = killed ? Math.max(basePush, gameConfig.combat.killPush) : basePush;
  hit.vx = (dx * 2 * push) / (hit.pushTicks + 1);
  hit.vz = (dz * 2 * push) / (hit.pushTicks + 1);
  emit({
    type: "impact",
    tick: state.tick,
    playerId: player.id,
    x: hit.x - dx * 0.3,
    y: hit.y,
    z: hit.z - dz * 0.3,
    heavy,
    brokeGuard: false,
    ...(killed ? { kill: true } : {}),
    ...(interrupted ? { interrupt: true } : {}),
    move: shot.name,
    slot: "gun",
    feel,
    reaction: shot.reaction,
    force: killed ? Math.max(shot.force, 1.55) : shot.force,
    side,
    dx,
    dz,
  });
  return { killed, interrupted };
}
