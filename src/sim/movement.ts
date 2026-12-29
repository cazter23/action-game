import { gameConfig } from "./gameConfig";
import type { ActionInput } from "./input";
import { PROP_TYPES, type RoomDef } from "./stages";

export const radius = 0.36;
export const capsuleHeight = 1.85;
export const verticalHitRange = 1.55;
export function spawnMotion(room: RoomDef) {
  const [x, z] = room.spawn;
  return { x, y: 0, z, vx: 0, vy: 0, vz: 0, yaw: 0, distance: 0, locked: false };
}
export type Motion = ReturnType<typeof spawnMotion>;
export function angleDelta(from: number, to: number) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

// On a level floor the upright capsule reduces to a disc. Subdivide by radius
// so even a thin solid can't be skipped between two overlap checks.
export function slide(body: Motion, room: RoomDef, dx: number, dz: number) {
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (radius * 0.5)));
  const limitX = room.width / 2 - radius,
    limitZ = room.depth / 2 - radius;
  for (let i = 0; i < steps; i++) {
    body.x = clamp(body.x + dx / steps, -limitX, limitX);
    body.z = clamp(body.z + dz / steps, -limitZ, limitZ);
    for (const {
      kind,
      center: [x, y, z],
      size: [w, h, d],
    } of room.props) {
      if (!PROP_TYPES[kind].solid || y - h / 2 >= body.y + capsuleHeight || y + h / 2 <= body.y)
        continue;
      const nx = body.x - clamp(body.x, x - w / 2, x + w / 2);
      const nz = body.z - clamp(body.z, z - d / 2, z + d / 2);
      const separation = Math.hypot(nx, nz);
      if (separation >= radius || separation === 0) continue;
      const push = radius / separation - 1;
      body.x += nx * push;
      body.z += nz * push;
    }
  }
}

export function stepVertical(
  body: Motion,
  dt: number,
  gravity = gameConfig.vertical.gravity,
): boolean {
  if (body.y <= 0 && body.vy <= 0) {
    body.y = 0;
    body.vy = 0;
    return true;
  }
  body.vy = Math.max(-gameConfig.vertical.maxFallSpeed, body.vy - gravity * dt);
  body.y += body.vy * dt;
  if (body.y <= 0) {
    body.y = 0;
    body.vy = 0;
    return true;
  }
  return false;
}

export function move(
  body: Motion,
  input: ActionInput,
  room: RoomDef,
  dt: number,
  target: { x: number; z: number },
) {
  const { speed, acceleration, braking, turnRate } = gameConfig.movement;
  const airborne = body.y > 0;
  const control = airborne ? gameConfig.vertical.airControl : 1;
  const magnitude = Math.hypot(input.x, input.z);
  const scale = speed / Math.max(1, magnitude);
  const diffX = input.x * scale - body.vx,
    diffZ = input.z * scale - body.vz;
  const change = Math.hypot(diffX, diffZ);
  const amount =
    change > 0
      ? Math.min(1, ((magnitude > 0 ? acceleration : braking) * control * dt) / change)
      : 0;
  const x = body.x,
    z = body.z;
  slide(body, room, (body.vx + diffX * amount) * dt, (body.vz + diffZ * amount) * dt);
  // Base velocity and stride on actual displacement, including contact.
  body.vx = (body.x - x) / dt;
  body.vz = (body.z - z) / dt;
  if (!airborne) body.distance += Math.hypot(body.x - x, body.z - z);

  const toX = body.x - target.x,
    toZ = body.z - target.z;
  if (!body.locked && magnitude < 0.001 && input.lookYaw === undefined) return;
  const facing = body.locked
    ? Math.atan2(toX, toZ)
    : (input.lookYaw ?? Math.atan2(-input.x, -input.z));
  body.yaw += clamp(angleDelta(body.yaw, facing), -turnRate * dt, turnRate * dt);
}
