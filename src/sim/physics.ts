import { landTarget } from "./enemies/grunt";
import type { State } from "./game";
import { gameConfig } from "./gameConfig";
import { capsuleHeight, slide, stepVertical, verticalHitRange } from "./movement";
import type { RoomDef } from "./stages";
import { activeTarget, liveTargets } from "./targeting";
import { getActiveWeapon, isMeleeWeapon } from "./weapons";

export function stepTargetPhysics(state: State, room: RoomDef, dt: number) {
  const targets = liveTargets(state);
  for (const player of state.players) {
    if (player.combat.phase !== "plunge") continue;
    const weapon = getActiveWeapon(player, player.combat.slot);
    if (!isMeleeWeapon(weapon)) continue;
    const airHeavy = weapon.airHeavy;
    if (!airHeavy) continue;
    const body = player.motion;
    for (const target of targets) {
      if (
        target.y > 0 &&
        Math.abs(target.y - body.y) < verticalHitRange &&
        Math.hypot(target.x - body.x, target.z - body.z) <= 1.6
      ) {
        target.vy = Math.min(target.vy, -airHeavy.plungeSpeed);
        target.juggleTicks = 0;
        target.slammed = true;
        target.dragged = true;
      }
    }
  }
  if (!state.players.some((p) => p.combat.phase === "plunge")) {
    for (const target of targets) target.dragged = false;
  }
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
}

export function stepSeparation(state: State, room: RoomDef) {
  const targets = liveTargets(state);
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
