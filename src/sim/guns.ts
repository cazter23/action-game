import { recordHit } from "./combo";
import type { PlayerState, State } from "./game";
import { gameConfig } from "./gameConfig";
import { applyGunHit, type Impact } from "./hits";
import { consume } from "./input";
import { angleDelta } from "./movement";
import { liveTargets, type Target, targetFor } from "./targeting";
import { type GunWeapon, getActiveWeapon, isGunWeapon } from "./weapons";

export type ShotEvent = {
  type: "shot";
  playerId: number;
  tick: number;
  fromX: number;
  fromY: number;
  fromZ: number;
  toX: number;
  toY: number;
  toZ: number;
  hit: boolean;
  heavy: boolean;
  side: -1 | 1;
  dry?: boolean;
  interrupt?: boolean;
};

export function spawnGun(capacity: number) {
  return {
    phase: "idle" as "idle" | "charge" | "fire",
    frame: 0,
    cooldown: 0,
    chamber: capacity,
    passiveTicks: 0,
    dryTicks: 0,
    refillTicks: 0,
    side: 1 as -1 | 1,
    heavy: false,
    holdBonus: 0,
    released: false,
    airShots: 0,
    aimYaw: 0,
    activeTicks: 0,
    split: false,
  };
}

export function aimingPistols(player: PlayerState) {
  const { gun } = player;
  const { drawnTicks, aimTicks } = gameConfig.gun;
  return gun.phase !== "idle" || gun.activeTicks > drawnTicks - aimTicks;
}

export function refillChamber(player: PlayerState, amount: number) {
  const cap = player.stats.chamberCapacity;
  if (player.gun.chamber < cap) {
    player.gun.chamber = Math.min(cap, player.gun.chamber + amount);
    player.gun.refillTicks = 12;
  }
  player.gun.passiveTicks = 0;
}

function validGunTarget(state: State, target: Target) {
  return !(target === state.grunt && (state.grunt.phase === "out" || state.grunt.phase === "down"));
}

export function selectGunTargets(
  state: State,
  player: PlayerState,
  range: number,
  maxTargets: number,
): Target[] {
  const body = player.motion;
  const facing = player.input.current.lookYaw ?? body.yaw;
  const forwardX = -Math.sin(facing);
  const forwardZ = -Math.cos(facing);
  const locked = body.locked ? targetFor(state, player.focus) : null;
  const candidates = liveTargets(state).filter((t) => {
    if (!validGunTarget(state, t)) return false;
    const dx = t.x - body.x,
      dz = t.z - body.z;
    // An unlocked shot should never turn back toward the retreat direction.
    if (
      player.input.current.lookYaw !== undefined &&
      t !== locked &&
      dx * forwardX + dz * forwardZ < 0
    )
      return false;
    return Math.hypot(dx, dz) <= range;
  });
  if (!candidates.length) return [];

  const previous = player.combat.combo.target;
  const follow = previous ? targetFor(state, previous) : null;
  const scored = candidates.map((target) => {
    const dx = target.x - body.x;
    const dz = target.z - body.z;
    const gap = Math.hypot(dx, dz);
    const dot = (dx * forwardX + dz * forwardZ) / Math.max(gap, 0.001);
    const threat = target === state.grunt && state.grunt.phase === "windup";
    const priority = target === locked ? 3 : threat ? 2 : target === follow ? 1 : 0;
    const airborne = target.y > 0.1 || target.launched;
    const score = dot * 3.5 - gap * 0.18 + (airborne ? 2.5 : 0);
    return { target, priority, score };
  });
  scored.sort((a, b) => b.priority - a.priority || b.score - a.score);
  return scored.slice(0, maxTargets).map((entry) => entry.target);
}

function barrelOrigin(body: PlayerState["motion"], yaw: number, side: -1 | 1) {
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  const rx = Math.cos(yaw);
  const rz = -Math.sin(yaw);
  return {
    x: body.x + fx * 0.52 + rx * side * 0.24,
    y: body.y + 1.32,
    z: body.z + fz * 0.52 + rz * side * 0.24,
  };
}

function fireGun(
  state: State,
  player: PlayerState,
  weapon: GunWeapon,
  heavy: boolean,
  emit: (event: ShotEvent | Impact) => void,
) {
  const { motion: body, gun, combat: c } = player;
  const shot = heavy ? weapon.burst : weapon.tap;
  gun.chamber = Math.max(0, gun.chamber - Math.min(gun.chamber, shot.cost));
  gun.passiveTicks = 0;
  gun.phase = "fire";
  gun.frame = 0;
  gun.cooldown = shot.cooldown;
  gun.activeTicks = gameConfig.gun.drawnTicks;
  gun.side = gun.side === 1 ? -1 : 1;

  const targets = selectGunTargets(state, player, weapon.range, shot.maxTargets);
  gun.split = targets.length > 1;
  const primary = targets[0];
  if (primary) {
    gun.aimYaw = Math.atan2(body.x - primary.x, body.z - primary.z);
  } else {
    gun.aimYaw = player.input.current.lookYaw ?? body.yaw;
  }

  if (body.y > 0.05 && gun.airShots < weapon.maxAirShots) {
    const hover = shot.hoverVy ?? 1.5;
    body.vy = Math.max(body.vy, hover);
    c.airHangTicks = Math.max(c.airHangTicks, shot.playerHangTicks ?? 12);
    gun.airShots++;
  }

  if (!targets.length) {
    const origin = barrelOrigin(body, gun.aimYaw, gun.side);
    const fx = -Math.sin(gun.aimYaw);
    const fz = -Math.cos(gun.aimYaw);
    const dist = weapon.range * 0.7;
    emit({
      type: "shot",
      playerId: player.id,
      tick: state.tick,
      fromX: origin.x,
      fromY: origin.y,
      fromZ: origin.z,
      toX: origin.x + fx * dist,
      toY: origin.y,
      toZ: origin.z + fz * dist,
      hit: false,
      heavy,
      side: gun.side,
    });
    return;
  }

  for (let i = 0; i < targets.length; i++) {
    const target = targets[i];
    if (!target) continue;
    const shotSide: -1 | 1 = i === 0 ? gun.side : gun.side === 1 ? -1 : 1;
    const tx = target.x - body.x;
    const tz = target.z - body.z;
    const dist = Math.hypot(tx, tz) || 0.001;
    const dx = tx / dist;
    const dz = tz / dist;
    const yaw = Math.atan2(-dx, -dz);
    const origin = barrelOrigin(body, yaw, shotSide);
    const { interrupted } = applyGunHit(
      state,
      player,
      shot,
      target,
      emit,
      dx,
      dz,
      weapon.feel,
      shotSide,
      heavy,
    );
    emit({
      type: "shot",
      playerId: player.id,
      tick: state.tick,
      fromX: origin.x,
      fromY: origin.y,
      fromZ: origin.z,
      toX: target.x - dx * 0.28,
      toY: target.y + 1.24,
      toZ: target.z - dz * 0.28,
      hit: true,
      heavy,
      side: shotSide,
      ...(interrupted ? { interrupt: true } : {}),
    });
  }
  if (primary) recordHit(state, player, "gun", primary);
}

export function stepGuns(state: State, emit: (event: ShotEvent | Impact) => void) {
  const cfg = gameConfig.gun;
  for (const player of state.players) {
    const { gun, combat: c, motion: body, input } = player;
    const raw = getActiveWeapon(player, "gun");
    if (!isGunWeapon(raw)) continue;
    const weapon: GunWeapon = raw;

    if (gun.cooldown > 0) gun.cooldown--;
    if (gun.dryTicks > 0) gun.dryTicks--;
    if (gun.refillTicks > 0) gun.refillTicks--;
    if (gun.activeTicks > 0) gun.activeTicks--;

    if (state.grunt?.phase === "out" || player.defense.action !== "ready") {
      gun.phase = "idle";
      continue;
    }

    if (c.phase === "startup" || c.phase === "plunge") {
      gun.phase = "idle";
      continue;
    }

    if (gun.phase === "fire") {
      const recovery = gun.heavy ? weapon.burst.recovery : weapon.tap.recovery;
      if (++gun.frame >= recovery) gun.phase = "idle";
    }

    const canCancelMelee =
      c.phase === "idle" || (c.phase === "recovery" && (c.hit || c.frame >= 4));
    if (gun.phase === "idle" && gun.cooldown === 0 && canCancelMelee && consume(input, "gun")) {
      if (gun.chamber <= 0) {
        gun.dryTicks = 12;
        gun.cooldown = 10;
        gun.activeTicks = Math.max(gun.activeTicks, 36);
        const origin = barrelOrigin(body, body.yaw, gun.side);
        emit({
          type: "shot",
          playerId: player.id,
          tick: state.tick,
          fromX: origin.x,
          fromY: origin.y,
          fromZ: origin.z,
          toX: origin.x,
          toY: origin.y,
          toZ: origin.z,
          hit: false,
          heavy: false,
          side: gun.side,
          dry: true,
        });
      } else {
        if (c.phase === "recovery") {
          c.phase = "idle";
          c.zip = "none";
        }
        gun.phase = "charge";
        gun.frame = 0;
        gun.heavy = false;
        gun.released = false;
        gun.split = false;
        const preHeld = Math.max(0, (input.heldTicks.gun ?? 1) - 1);
        gun.holdBonus = Math.min(4, Math.max(0, weapon.hold - 3), preHeld);
        gun.activeTicks = gameConfig.gun.drawnTicks;
      }
    }

    // Track with the upper body while the feet keep their travel-independent facing.
    if (aimingPistols(player)) {
      const preview = selectGunTargets(state, player, weapon.range, 1)[0];
      const aim = preview
        ? Math.atan2(body.x - preview.x, body.z - preview.z)
        : (input.current.lookYaw ?? body.yaw);
      if (gun.phase === "charge" && gun.frame === 0) gun.aimYaw = aim;
      else gun.aimYaw += Math.max(-0.2, Math.min(0.2, angleDelta(gun.aimYaw, aim)));
    }

    if (gun.phase === "charge") {
      gun.frame++;
      const chargeFrame = gun.frame + gun.holdBonus;
      if (!input.current.held.includes("gun")) gun.released = true;
      if (!gun.released && chargeFrame >= weapon.hold) gun.heavy = true;
      if (gun.heavy || (gun.released && gun.frame >= weapon.tap.startup)) {
        fireGun(state, player, weapon, gun.heavy, emit);
      }
    }

    const cap = player.stats.chamberCapacity;
    if (gun.chamber < cap && gun.phase === "idle" && gun.cooldown === 0) {
      gun.passiveTicks++;
      if (
        gun.passiveTicks >= cfg.passiveDelayTicks &&
        (gun.passiveTicks - cfg.passiveDelayTicks) % cfg.passiveIntervalTicks === 0
      ) {
        gun.chamber++;
        gun.refillTicks = 10;
      }
    } else if (gun.chamber >= cap) {
      gun.passiveTicks = 0;
    }
  }
}
