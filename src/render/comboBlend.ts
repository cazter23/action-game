import { MathUtils, type Object3D } from "three";
import type { PlayerState } from "../sim/game";

// Capture the actual pose at the cancel, including partial recovery. The next
// windup can then start from that pose even when a different weapon takes over.
export function createComboBlend(pelvis: Object3D, joints: Object3D[]) {
  const poses = joints.map((joint) => ({ joint, from: joint.quaternion.clone() }));
  const origin = pelvis.position.clone();
  let previous: PlayerState["combat"]["phase"] = "idle";
  let lastFrame = 0;
  let lastDescentStart = 0;
  let blending = false;
  let fromSpin = 0;
  let lastSpin = 0;
  const capture = () => {
    origin.copy(pelvis.position);
    for (const { joint, from } of poses) from.copy(joint.quaternion);
    fromSpin = lastSpin;
  };
  return {
    begin(c: PlayerState["combat"], reset: boolean) {
      if (reset) fromSpin = lastSpin = 0;
      if (reset || c.phase !== "startup") {
        blending = false;
        lastFrame = 0;
      } else if (previous !== "startup") {
        blending = c.combo.remaining > 0;
        if (blending) capture();
      } else if (c.frame < lastFrame || c.descentStart !== lastDescentStart) {
        // Re-capture when a delayed release rewinds startup into a rush or dive.
        blending = true;
        capture();
      }
      previous = c.phase;
      lastFrame = c.phase === "startup" ? c.frame : 0;
      lastDescentStart = c.descentStart;
    },
    apply(frame: number, startup: number, spin: number) {
      lastSpin = spin;
      if (!blending) return spin;
      const remaining = 1 - MathUtils.smoothstep(frame, 0, Math.max(1, Math.min(5, startup - 1)));
      if (remaining <= 0) {
        blending = false;
        return spin;
      }
      pelvis.position.lerp(origin, remaining);
      for (const { joint, from } of poses) joint.quaternion.slerp(from, remaining);
      lastSpin = MathUtils.lerp(spin, fromSpin, remaining);
      return lastSpin;
    },
  };
}
