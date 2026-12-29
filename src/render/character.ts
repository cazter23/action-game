import { CircleGeometry, Mesh, MeshBasicMaterial, type Scene } from "three";
import { angleDelta, type Motion } from "../sim/movement";
import { makeRogue } from "./rogue";

export interface CharacterRig {
  pose(body: Motion, time: number, turn: number): void;
}

export function createCharacter(scene: Scene): CharacterRig {
  const { root, pelvis, torso, head, limbs, scarf } = makeRogue();
  const shadow = new Mesh(
    new CircleGeometry(0.46, 24),
    new MeshBasicMaterial({
      color: "#1c131a",
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.y = 0.65;
  shadow.position.y = 0.021;
  root.add(shadow);
  scene.add(root);
  return {
    pose(body, time, turn) {
      const speed = Math.hypot(body.vx, body.vz);
      const run = Math.min(1, speed / 5.8);
      const blend = Math.min(1, speed / 2.8);
      const cycle = (body.distance / 3.05) % 1;
      const phase = cycle * 2 * Math.PI;
      const breath = Math.sin(time * 3.25);
      const direction = angleDelta(body.yaw, Math.atan2(-body.vx, -body.vz));
      const forward = Math.cos(direction),
        across = -Math.sin(direction);
      const height = 0.906 + 0.006 * breath - run * (0.065 + 0.032 * Math.cos(phase * 2));
      root.position.set(body.x, 0, body.z);
      root.rotation.y = body.yaw;
      pelvis.position.y = height;
      torso.rotation.set(
        -0.1 - run * (forward > 0 ? 0.265 : 0.085) * forward,
        0.31 * (1 - blend) - 0.18 * Math.sin(phase) * run,
        -0.045 * (1 - blend) - 0.13 * run * across + 0.09 * turn,
      );
      head.rotation.set(-torso.rotation.x * 0.8, -torso.rotation.y * 0.82, -torso.rotation.z * 0.8);
      for (const { s, thigh, shin, foot, arm, elbow, hand } of limbs) {
        // Plant for 24% of the cycle at exactly the ground speed. The
        // returning foot folds up behind, then swings past the planted foot.
        const t = (cycle + (s > 0 ? 0 : 0.5) + 0.12) % 1;
        const swing = Math.max(0, (t - 0.24) / 0.76);
        const lift = Math.sin(Math.PI * swing) * blend;
        const reach = (t <= 0.24 ? (0.12 - t) * 3.05 : -0.366 * Math.cos(Math.PI * swing)) * blend;
        const stride = reach / 0.366;
        // Solve two equal leg links to a ground-relative ankle. Spread is
        // applied first, leaving a planar knee solve and level planted sole.
        const dx =
          s * (0.128 - 0.1 * blend + 0.12 * blend * Math.abs(across)) + reach * across * 0.44;
        const dz = 0.155 * s * (1 - blend) - reach * forward + 0.12 * lift * forward;
        const down = height - 0.098 - lift * (0.11 + 0.21 * run);
        const spread = Math.atan2(dx, down);
        const bend = Math.acos(Math.min(1, Math.hypot(dx, down, dz) / 0.88));
        const hip = Math.atan2(-dz, Math.hypot(dx, down)) + bend;
        thigh.rotation.set(hip, 0, spread, "ZXY");
        shin.rotation.x = -2 * bend;
        foot.rotation.set(2 * bend - hip - 0.44 * lift, -0.12 * s * (1 - blend), -spread, "XZY");
        arm.rotation.set(
          -0.16 - 0.18 * s * (1 - blend) - 0.26 * run - 0.81 * stride * forward + breath * 0.024,
          0,
          s * (0.23 + 0.1 * run),
        );
        elbow.rotation.x = 0.97 + 0.43 * run - 0.105 * s;
        hand.rotation.z = -s * 0.12;
      }
      scarf(time, run, turn, torso.rotation.y);
    },
  };
}
