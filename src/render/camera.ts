import { MathUtils, PerspectiveCamera } from "three";
import { angleDelta, type Motion } from "../sim/movement";
import type { RoomDef } from "../sim/stages";

export function createCameraController(room: RoomDef) {
  const camera = new PerspectiveCamera(49, 1, 0.06, 200);
  let yaw = 0,
    pitch = 0,
    distance = 0;
  let pullback = 0,
    focus = 0;
  function reset() {
    pullback = focus = 0;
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
      focus += 0.18 * (Number(body.locked) - focus);
      pitch = MathUtils.clamp(pitch + dy, -0.52, 1.53);
      if (body.locked) {
        const aim = Math.atan2(body.x - target.x, body.z - target.z);
        const gap = Math.hypot(body.x - target.x, body.z - target.z);
        const offset = Math.min(0.82, 2.1 / gap) * Math.min(1, camera.aspect);
        yaw += MathUtils.clamp(angleDelta(yaw, aim + offset) * 0.3, -0.18, 0.18);
        return aim;
      }
      yaw -= dx;
      return yaw;
    },
    zoom(delta: number) {
      distance = MathUtils.clamp(distance + delta, 3.15, 7.4);
    },
    follow(body: Motion) {
      const ux = Math.sin(yaw),
        uz = Math.cos(yaw);
      const desired = distance + pullback;
      const elevation = MathUtils.lerp(pitch, MathUtils.clamp(pitch, 0.44, 1.12), focus);
      // Ease closer at low angles so the floor doesn't cut off upward look.
      const low = MathUtils.smoothstep(-elevation, 0, 0.52);
      const boom = MathUtils.lerp(desired, 3.15, low);
      // Shorten the boom at the buildings, lifting it to keep both feet in view.
      const xClearance = room.width / 2 + 2.35;
      const zClearance = room.depth / 2 + 1.6;
      const radius = Math.min(
        boom * Math.cos(elevation),
        (xClearance - Math.sign(ux) * body.x) / (Math.abs(ux) || 0.001),
        (zClearance - Math.sign(uz) * body.z) / (Math.abs(uz) || 0.001),
      );
      const targetY = MathUtils.lerp(Math.min(1.48, 0.59 + radius * 0.178), 1, low);
      const lift = Math.sqrt(
        Math.max(0, Math.min(boom * Math.cos(elevation), 3.9) ** 2 - radius ** 2),
      );
      const rise = boom * Math.sin(elevation);
      const height =
        elevation < 0
          ? Math.max(0.16, targetY + rise + lift * (1 - low))
          : targetY + Math.max(rise, lift);
      camera.position.set(body.x + ux * radius, height, body.z + uz * radius);
      camera.lookAt(body.x, targetY, body.z);
    },
  };
}
