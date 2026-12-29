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
    yaw = 0;
    pitch = 0.145;
    distance = 5.15;
  }
  reset();
  return {
    camera,
    reset,
    steer(body: Motion, dx: number, dy: number) {
      pullback += 0.12 * (Math.min(0.46, Math.hypot(body.vx, body.vz) * 0.072) - pullback);
      focus += 0.18 * (Number(body.locked) - focus);
      pitch = MathUtils.clamp(pitch + dy, 0.025, 1.12);
      if (body.locked) {
        const aim = Math.atan2(body.x - room.focus[0], body.z - room.focus[1]);
        yaw += MathUtils.clamp(angleDelta(yaw, aim) * 0.3, -0.18, 0.18);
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
      const elevation = pitch + focus * Math.max(0, 0.44 - pitch);
      // Shorten the boom at the buildings, lifting it to keep both feet in view.
      const xClearance = room.width / 2 + 2.35;
      const zClearance = room.depth / 2 + 1.6;
      const radius = Math.min(
        desired * Math.cos(elevation),
        (xClearance - Math.sign(ux) * body.x) / (Math.abs(ux) || 0.001),
        (zClearance - Math.sign(uz) * body.z) / (Math.abs(uz) || 0.001),
      );
      const height = Math.max(
        desired * Math.sin(elevation),
        Math.sqrt(Math.max(0, Math.min(desired, 3.9) ** 2 - radius ** 2)),
      );
      const targetY = Math.min(1.48, 0.59 + radius * 0.178);
      camera.position.set(body.x + ux * radius, targetY + height, body.z + uz * radius);
      camera.lookAt(body.x, targetY, body.z);
    },
  };
}
