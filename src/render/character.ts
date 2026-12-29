import { CircleGeometry, MathUtils, Mesh, MeshBasicMaterial, type Scene } from "three";
import { strike } from "../sim/combat";
import type { PlayerState } from "../sim/game";
import { angleDelta, type Motion } from "../sim/movement";
import { makeRogue } from "./rogue";

export interface CharacterRig {
  pose(body: Motion, time: number, turn: number, player: PlayerState): void;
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
  shadow.layers.set(1);
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.y = 0.65;
  shadow.position.y = 0.021;
  root.add(shadow);
  scene.add(root);
  return {
    pose(body, time, turn, player) {
      const c = player.combat;
      const punch = strike(player);
      const recovering = c.phase === "recovery";
      const hook = "arc" in punch;
      const force = punch.force;
      const side = punch.side;
      // Keep the hips loaded through contact. Let the shoulder pass the
      // planting foot before the hand draws back to guard.
      const release = recovering ? c.frame / punch.recovery : 0;
      const weight = recovering
        ? 1 - MathUtils.smoothstep(release, 0.23, 1)
        : c.phase === "startup"
          ? MathUtils.smoothstep(c.frame, 0, 3)
          : 0;
      const drive =
        c.phase === "startup" && (c.released || c.heavy)
          ? Math.max(0, 1 - (punch.startup - c.frame) / 3) ** 3
          : 0;
      const extend = recovering ? 1 - MathUtils.smoothstep(release, 0.15, 0.86) : drive;
      const follow = recovering ? Math.sin(Math.PI * Math.min(1, release * 2)) : 0;
      const wind = recovering ? 0 : weight * (1 - drive);
      const load = wind * (0.8 + 0.6 * MathUtils.smoothstep(c.frame, 4, 13));
      const twist = side * ((hook ? 0.8 : 0.46) * extend + 0.23 * follow - 0.59 * load);
      const shift = 0.105 * load - (0.08 * extend + 0.055 * follow) * force;
      const pivot = twist * 0.31;
      const speed = Math.hypot(body.vx, body.vz);
      const run = Math.min(1, speed / 5.8);
      const blend = Math.min(1, speed / 2.8);
      const cycle = (body.distance / 3.05) % 1;
      const phase = cycle * 2 * Math.PI;
      const breath = Math.sin(time * 3.25);
      const direction = angleDelta(body.yaw, Math.atan2(-body.vx, -body.vz));
      const forward = Math.cos(direction),
        across = -Math.sin(direction);
      const height =
        0.906 -
        0.105 * load -
        0.064 * extend +
        0.006 * breath -
        run * (0.065 + 0.032 * Math.cos(phase * 2));
      root.position.set(body.x, body.y, body.z);
      root.rotation.y = body.yaw;
      const air = 1 / (1 + Math.max(0, body.y) * 0.35);
      shadow.position.y = 0.021 - body.y;
      shadow.scale.set(air, 0.65 * air, 1);
      shadow.material.opacity = 0.22 * air;
      pelvis.position.set(0, height, shift);
      pelvis.rotation.set(0, pivot, 0);
      torso.rotation.set(
        -0.1 - run * (forward > 0 ? 0.265 : 0.085) * forward,
        0.31 * (1 - blend) - 0.18 * Math.sin(phase) * run,
        -0.045 * (1 - blend) - 0.13 * run * across + 0.09 * turn,
      );
      torso.rotation.x -= 0.13 * load + 0.27 * extend + 0.095 * follow;
      torso.rotation.y = torso.rotation.y * (1 - weight) + twist - pivot;
      torso.rotation.z -= side * (0.17 * load - 0.11 * extend);
      head.rotation.set(
        -torso.rotation.x * 0.8,
        -(torso.rotation.y + pivot) * 0.82,
        -torso.rotation.z * 0.8,
      );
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
        const stanceX =
          s * (0.128 - 0.1 * blend + 0.12 * blend * Math.abs(across)) + reach * across * 0.44;
        const stanceZ =
          s * 0.25 * weight +
          0.155 * s * (1 - blend) * (1 - weight) -
          reach * forward +
          0.12 * lift * forward;
        // Undo the pelvis turn and weight transfer in the ankle targets.
        const footX = stanceX + s * 0.101,
          footZ = stanceZ - shift;
        const dx = Math.cos(pivot) * footX - Math.sin(pivot) * footZ - s * 0.101;
        const dz = Math.sin(pivot) * footX + Math.cos(pivot) * footZ;
        const down = height - 0.098 - lift * (0.11 + 0.21 * run);
        const spread = Math.atan2(dx, down);
        const bend = Math.acos(Math.min(1, Math.hypot(dx, down, dz) / 0.88));
        const hip = Math.atan2(-dz, Math.hypot(dx, down)) + bend;
        thigh.rotation.set(hip, 0, spread, "ZXY");
        shin.rotation.x = -2 * bend;
        foot.rotation.set(
          2 * bend - hip - 0.44 * lift,
          -0.12 * s * (1 - blend) - pivot,
          -spread,
          "XZY",
        );
        arm.rotation.set(
          -0.16 - 0.18 * s * (1 - blend) - 0.26 * run - 0.81 * stride * forward + breath * 0.024,
          0,
          s * (0.23 + 0.1 * run),
        );
        elbow.rotation.x = 0.97 + 0.43 * run - 0.105 * s;
        const active = s === side;
        const reachArm = active ? extend : 0;
        arm.rotation.x =
          arm.rotation.x * (1 - weight) + (active ? -0.72 : 0.34) * weight + 2.56 * reachArm;
        arm.rotation.z += s * (0.4 * load - 0.25 * reachArm);
        arm.rotation.y = -twist * (hook ? 0.65 : 0.88);
        elbow.rotation.x += weight * 1.02 - 1.88 * reachArm;
        if (hook && active) {
          arm.rotation.z += side * (0.7 * wind + 0.25 * extend);
          arm.rotation.x -= 0.32 * extend;
          elbow.rotation.x += 0.69 * extend;
        }
        hand.rotation.z = -s * 0.12;
      }
      const d = player.defense;
      const evade = d.action === "dodge";
      if (d.action === "parry" || evade) {
        const lean = 1 - MathUtils.smoothstep(d.frame, d.duration * 0.5, d.duration);
        torso.rotation.x -= lean * (evade ? 0.75 : 0.24);
        torso.rotation.z += lean * (evade ? 0.36 : 0.12);
        pelvis.position.y -= lean * (evade ? 0.16 : 0.07);
        for (const { arm, elbow, thigh, shin, s } of limbs) {
          arm.rotation.x = evade ? -0.85 : 0.65;
          arm.rotation.z = s * (evade ? 0.68 : -0.42);
          elbow.rotation.x = evade ? 0.65 : 1.73;
          thigh.rotation.x += lean * (evade ? 0.43 : 0.2);
          shin.rotation.x -= lean * (evade ? 0.86 : 0.4);
        }
      } else if (d.action === "hurt") {
        torso.rotation.x += 0.78 * (1 - d.frame / d.duration);
        torso.rotation.z += 0.28;
      } else if (d.action === "out" || d.action === "down") {
        const fall =
          d.action === "out" ? 1 : Math.min(1, (d.frame + 1) / 6, (d.duration - d.frame) / 9);
        pelvis.rotation.x = fall * 1.47;
        pelvis.position.y -= 0.69 * fall;
        torso.rotation.y = 0;
      }
      scarf(time, run, turn, torso.rotation.y);
    },
  };
}
