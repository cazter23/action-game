import { MathUtils, PerspectiveCamera } from "three";
import { angleDelta, type Motion } from "../sim/movement";
import type { RoomDef } from "../sim/stages";

export function createCameraController(room: RoomDef) {
  const camera = new PerspectiveCamera(49, 1, 0.06, 200);
  let yaw = 0,
    pitch = 0,
    distance = 0;
  let manualTicks = 0;
  let pullback = 0,
    offset = 0,
    extraDistance = 0,
    liftTarget = 0,
    previousLift = 0,
    liftY = 0;
  function reset() {
    manualTicks = 0;
    pullback = offset = extraDistance = liftTarget = previousLift = liftY = 0;
    // Open at a three-quarter angle so the fighter doesn't hide the target.
    yaw = 0.68;
    pitch = 0.24;
    distance = 5.15;
  }
  reset();
  return {
    camera,
    reset,
    steer(body: Motion, dx: number, dy: number, target: Motion) {
      pullback += 0.12 * (Math.min(0.46, Math.hypot(body.vx, body.vz) * 0.072) - pullback);
      // Ease changes in vertical speed without overshooting a landing.
      previousLift = liftY;
      liftTarget += 0.3 * (Math.max(0, body.y) * 0.85 - liftTarget);
      liftY += 0.3 * (liftTarget - liftY);
      pitch = MathUtils.clamp(pitch + dy, -0.52, 1.53);
      yaw -= dx;
      if (dx || dy) manualTicks = 90;
      else if (manualTicks) manualTicks--;
      const x = target.x - body.x,
        z = target.z - body.z;
      const assist = body.locked && !manualTicks;
      // Horizontal projection at chest height. Only turn for a target outside
      // the central 65% of the frame, or one that has passed behind the hero.
      const lateral = x * Math.cos(yaw) - z * Math.sin(yaw);
      const depth = x * Math.sin(yaw) + z * Math.cos(yaw);
      const halfWidth =
        Math.max(0.1, distance + pullback + extraDistance - depth * Math.cos(pitch)) *
        Math.tan((camera.fov * Math.PI) / 360) *
        camera.aspect;
      const edge = Math.abs(lateral - offset) / halfWidth;
      if (assist && (edge > 0.65 || depth > 0.65)) {
        const aim = Math.atan2(-x, -z);
        const delta = angleDelta(yaw, aim);
        const strength = Math.min(1, Math.max((edge - 0.65) * 3, depth - 0.65));
        yaw += MathUtils.clamp(delta * 0.055, -0.038, 0.038) * strength;
      }
      const side = x * Math.cos(yaw) - z * Math.sin(yaw);
      const behind = x * Math.sin(yaw) + z * Math.cos(yaw);
      const limit = Math.min(1.2, distance * camera.aspect * 0.21);
      const center = MathUtils.clamp(side * 0.4, -limit, limit);
      const widen = Math.min(1.6, Math.max(0, behind * 0.55, Math.abs(side) * 0.18));
      const airPull = Math.min(1.2, Math.max(0, body.y) * 0.35);
      offset += 0.1 * ((assist ? center : 0) - offset);
      extraDistance += 0.1 * ((assist ? widen : 0) + airPull - extraDistance);
      return yaw;
    },
    zoom(delta: number) {
      distance = MathUtils.clamp(distance + delta, 3.15, 7.4);
    },
    follow(body: Motion, alpha: number) {
      const ux = Math.sin(yaw),
        uz = Math.cos(yaw);
      const desired = distance + pullback + extraDistance;
      const elevation = pitch;
      const focusX = body.x + uz * offset;
      const focusZ = body.z - ux * offset;
      // Ease closer at low angles so the floor doesn't cut off upward look.
      const low = MathUtils.smoothstep(-elevation, 0, 0.52);
      const boom = MathUtils.lerp(desired, 3.15, low);
      // Shorten the boom at the buildings, lifting it to keep both feet in view.
      const xClearance = room.width / 2 + 2.35;
      const zClearance = room.depth / 2 + 1.6;
      const radius = Math.min(
        boom * Math.cos(elevation),
        (xClearance - Math.sign(ux) * focusX) / (Math.abs(ux) || 0.001),
        (zClearance - Math.sign(uz) * focusZ) / (Math.abs(uz) || 0.001),
      );
      const targetY =
        MathUtils.lerp(Math.min(1.48, 0.59 + radius * 0.178), 1, low) +
        MathUtils.lerp(previousLift, liftY, alpha);
      const lift = Math.sqrt(
        Math.max(0, Math.min(boom * Math.cos(elevation), 3.9) ** 2 - radius ** 2),
      );
      const rise = boom * Math.sin(elevation);
      const height =
        elevation < 0
          ? Math.max(0.16, targetY + rise + lift * (1 - low))
          : Math.max(0.16, targetY + Math.max(rise, lift));
      camera.position.set(focusX + ux * radius, height, focusZ + uz * radius);
      camera.lookAt(focusX, targetY, focusZ);
    },
  };
}
