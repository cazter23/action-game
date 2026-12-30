import { CircleGeometry, MathUtils, Mesh, MeshBasicMaterial, type Scene } from "three";
import { strike } from "../sim/combat";
import type { PlayerState } from "../sim/game";
import { aimingPistols } from "../sim/guns";
import { angleDelta, type Motion } from "../sim/movement";
import { createComboBlend } from "./comboBlend";
import { makeRogue } from "./rogue";

export interface CharacterRig {
  pose(body: Motion, time: number, turn: number, player: PlayerState): void;
}

export function createCharacter(scene: Scene): CharacterRig {
  const { root, pelvis, torso, head, limbs, blade, sheathedHilt, pistols, scarf } = makeRogue();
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
  const comboBlend = createComboBlend(pelvis, [
    pelvis,
    torso,
    head,
    ...limbs.flatMap(({ arm, elbow, hand, thigh, shin, foot }) => [
      arm,
      elbow,
      hand,
      thigh,
      shin,
      foot,
    ]),
    ...(blade ? [blade] : []),
  ]);
  let alternate = false;
  let drawnUntil = -1;
  let lastTime = -1;
  return {
    pose(body, time, turn, player) {
      const c = player.combat;
      const move = strike(player);
      comboBlend.begin(c, time < lastTime);
      if (time < lastTime) {
        drawnUntil = -1;
        alternate = false;
      }
      lastTime = time;
      if (c.slot !== "blade") drawnUntil = -1;
      else if (c.phase !== "idle" || c.combo.remaining > 0) drawnUntil = time + 2.4;
      const isBlade = c.slot === "blade" && c.phase !== "idle";
      const gun = player.gun;
      const drawn = c.slot === "blade" && time <= drawnUntil && gun.activeTicks === 0;
      const isGun = c.phase === "idle" && aimingPistols(player);
      const gunDrawn = !drawn && !isBlade && c.phase === "idle" && gun.activeTicks > 0;
      if (blade) blade.visible = drawn;
      if (sheathedHilt) sheathedHilt.visible = !drawn;
      if (pistols) {
        pistols[0].visible = gunDrawn;
        pistols[1].visible = gunDrawn;
      }
      const recovering = c.phase === "recovery";
      const plunging = c.phase === "plunge";
      const hook = move.anim === "hook" || move.anim === "airCross";
      const isLaunch = isBlade && move.reaction === "launch";
      const chargeFrame = c.phase === "startup" ? c.frame + c.holdBonus : c.frame;
      const activeFrame = c.heavy ? chargeFrame : c.frame;
      const launchCoil =
        isBlade && !c.air && c.phase === "startup" && !c.released
          ? MathUtils.smoothstep(chargeFrame, 3, 8)
          : 0;
      const launchPose = isLaunch ? 1 : launchCoil;
      const isSlam = isBlade && (plunging || (c.air && c.heavy));
      const isFistSlam = !isBlade && c.slot === "fists" && (plunging || (c.air && c.heavy));
      const isAirKnee = !isBlade && c.air && c.phase !== "idle" && move.anim === "knee";
      const isMeteorCross = !isBlade && c.air && c.phase !== "idle" && move.anim === "airCross";
      const isStep = c.phase === "idle" && c.stepTicks > 0 && body.y > 0.1;
      const stepPop = isStep ? Math.sin((c.stepTicks / 12) * Math.PI) : 0;
      const isSpin = isBlade && move.anim === "spin";
      const diving = c.phase === "startup" && c.tracking && !c.air && body.y > 0;
      const rush =
        c.phase === "startup" && (c.zip === "rushing" || diving)
          ? Math.sin(
              Math.PI *
                Math.min(
                  1,
                  (c.frame - c.descentStart) / Math.max(1, move.startup - c.descentStart),
                ),
            )
          : 0;
      const dive = diving ? rush * MathUtils.smoothstep(body.y, 0, 0.4) : 0;
      const force = move.force;
      // Keep the same hand through recovery even if a KO clears the combo.
      if (c.phase === "idle") alternate = false;
      if (c.phase === "startup") alternate = c.combo.groundSteps % 6 >= 3;
      const secondPass = alternate && !c.air && !c.heavy;
      const side = secondPass && !isBlade ? -move.side : move.side;
      // Keep the hips loaded through contact. Let the shoulder pass the
      // planting foot before the hand draws back to guard.
      const release = recovering ? c.frame / Math.max(1, move.recovery) : 0;
      const weight = recovering
        ? 1 - MathUtils.smoothstep(release, 0.23, 1)
        : plunging
          ? 1
          : c.phase === "startup"
            ? MathUtils.smoothstep(c.frame, 0, 3)
            : 0;
      const drive = plunging
        ? 1
        : c.phase === "startup" && (c.released || c.heavy)
          ? MathUtils.smoothstep(activeFrame, move.startup - 3, move.startup)
          : 0;
      const extend = recovering ? 1 - MathUtils.smoothstep(release, 0.15, 0.86) : drive;
      const follow = recovering ? Math.sin(Math.PI * Math.min(1, release * 2)) : 0;
      const wind = recovering || plunging ? 0 : weight * (1 - drive);
      const load = wind * (0.8 + 0.6 * MathUtils.smoothstep(chargeFrame, 4, 13));
      const fistTwist = side * ((hook ? 0.8 : 0.46) * extend + 0.23 * follow - 0.59 * load);
      const bladeTwist = isSlam
        ? 0.12 * extend
        : MathUtils.lerp(
            side * (1.05 * extend + 0.28 * follow - 0.82 * load),
            0.52 * extend - 0.65 * load,
            launchPose,
          );
      const twist = isBlade ? bladeTwist : fistTwist;
      const shift = -0.16 * rush + 0.105 * load - (0.08 * extend + 0.055 * follow) * force;
      const pivot = twist * 0.31;
      const speed = Math.hypot(body.vx, body.vz);
      const airBlend = MathUtils.smoothstep(body.y, 0.04, 0.32);
      const run = Math.min(1, speed / 5.8) * (1 - airBlend);
      const blend = Math.min(1, speed / 2.8) * (1 - airBlend);
      const cycle = (body.distance / 3.05) % 1;
      const phase = cycle * 2 * Math.PI;
      const breath = Math.sin(time * 3.25);
      const direction = angleDelta(body.yaw, Math.atan2(-body.vx, -body.vz));
      const forward = Math.cos(direction),
        across = -Math.sin(direction);
      const slamDrop =
        (isSlam || isFistSlam) && recovering ? 0.24 * extend : 0.16 * load * launchPose;
      const height =
        0.906 -
        0.12 * rush -
        0.105 * load -
        0.064 * extend -
        slamDrop +
        0.006 * breath -
        run * (0.065 + 0.032 * Math.cos(phase * 2));
      const spin = isSpin
        ? (recovering ? 0.45 + 0.55 * MathUtils.smoothstep(release, 0, 0.62) : 0.45 * drive) *
          Math.PI *
          2
        : isMeteorCross
          ? -side * (recovering ? 0.35 * (1 - release) : 0.35 * drive) * Math.PI
          : 0;
      root.position.set(body.x, body.y, body.z);

      const air = 1 / (1 + Math.max(0, body.y) * 0.35);
      shadow.position.y = 0.021 - body.y;
      shadow.scale.set(air, 0.65 * air, 1);
      shadow.material.opacity = 0.22 * air;
      pelvis.position.set(0, height, shift);
      pelvis.rotation.set(0, pivot, 0);
      torso.rotation.set(
        -0.1 -
          0.48 * rush -
          0.42 * dive -
          run * (forward > 0 ? 0.265 : 0.085) * forward -
          0.14 * airBlend -
          (drawn && !isBlade ? 0.07 * run : 0),
        0.31 * (1 - blend) -
          0.18 * Math.sin(phase) * run +
          (drawn && !isBlade ? 0.24 * (1 - blend) : 0),
        -0.045 * (1 - blend) - 0.13 * run * across + 0.09 * turn,
      );
      if (isSlam || isFistSlam) {
        torso.rotation.x += 0.38 * load - 0.66 * (plunging ? 1 : extend);
      } else if (isAirKnee) {
        torso.rotation.x += 0.22 * extend - 0.24 * load;
      } else if (isStep) {
        torso.rotation.x += 0.32 * stepPop;
      } else {
        const sweepX = -(0.13 * load + 0.27 * extend + 0.095 * follow);
        const launchX = -(0.36 * load - 0.34 * extend);
        torso.rotation.x += MathUtils.lerp(sweepX, launchX, launchPose);
      }
      torso.rotation.y = torso.rotation.y * (1 - weight) + twist - pivot;
      torso.rotation.z -= side * (0.17 * load - 0.11 * extend);
      const gunFire = isGun && gun.phase === "fire";
      const gunRecoil = gunFire ? Math.max(0, 1 - gun.frame / (gun.heavy ? 8 : 5)) : 0;
      const gunAimDelta = isGun
        ? MathUtils.clamp(angleDelta(body.yaw, gun.aimYaw), -Math.PI / 2, Math.PI / 2)
        : 0;
      if (isGun) {
        torso.rotation.y =
          torso.rotation.y * 0.2 +
          gunAimDelta * 0.65 +
          (gun.heavy ? 0 : -gun.side * 0.16 * gunRecoil);
        torso.rotation.x -= gunRecoil * (gun.heavy ? 0.18 : 0.08);
      }
      head.rotation.set(
        -torso.rotation.x * 0.8 - 0.28 * dive,
        -(torso.rotation.y + pivot) * 0.82,
        -torso.rotation.z * 0.8,
      );
      if (blade) {
        if (!isBlade) {
          blade.rotation.set(-Math.PI * 0.66, 0, 0.22);
        } else if (isSlam) {
          blade.rotation.set(plunging || recovering ? -Math.PI * 0.56 : -Math.PI * 0.35, 0, 0);
        } else if (isLaunch) {
          blade.rotation.set(-Math.PI * 0.38, 0, 0.22);
        } else if (isSpin) {
          blade.rotation.set(-Math.PI * 0.5, 0, 0.45 * extend);
        } else {
          const cut = secondPass ? -0.62 : -0.48;
          blade.rotation.set(Math.PI * cut, side * 0.25 * wind, side * 0.34 * extend);
        }
      }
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
          s * (0.25 * weight + 0.14 * rush) +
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
        // Blend into an athletic mid-air knee tuck while airborne (plus knee strikes & Enemy Step kicks).
        let airHip = s > 0 ? 0.92 : 0.32;
        let airShin = s > 0 ? -1.42 : -0.78;
        if (isAirKnee) {
          const strikeLeg = s === 1;
          airHip = strikeLeg
            ? MathUtils.lerp(0.5, 1.72, extend)
            : MathUtils.lerp(0.3, -0.52, extend);
          airShin = strikeLeg ? MathUtils.lerp(-0.9, -2.05, extend) : -0.45;
        } else if (isFistSlam && plunging) {
          airHip = s > 0 ? 1.15 : 0.72;
          airShin = s > 0 ? -1.75 : -1.25;
        } else if (isStep) {
          // Kick-off vault: back leg extends down, lead knee drives up.
          airHip = s > 0 ? 0.92 + 0.55 * stepPop : 0.32 - 0.85 * stepPop;
          airShin = s > 0 ? -1.42 - 0.45 * stepPop : -0.78 + 0.55 * stepPop;
        }
        if (dive > 0 && s < 0) {
          airHip -= 0.65 * dive;
          airShin += 0.5 * dive;
        }
        const hipAngle = MathUtils.lerp(hip, airHip, airBlend);
        const shinAngle = MathUtils.lerp(-2 * bend, airShin, airBlend);
        thigh.rotation.set(hipAngle, 0, spread * (1 - airBlend * 0.5), "ZXY");
        shin.rotation.x = shinAngle;
        foot.rotation.set(
          MathUtils.lerp(2 * bend - hip - 0.44 * lift, -0.35, airBlend),
          (-0.12 * s * (1 - blend) - pivot) * (1 - airBlend),
          -spread * (1 - airBlend * 0.5),
          "XZY",
        );
        arm.rotation.set(
          -0.16 - 0.18 * s * (1 - blend) - 0.26 * run - 0.81 * stride * forward + breath * 0.024,
          0,
          s * (0.23 + 0.1 * run + 0.18 * airBlend),
          isGun ? "YXZ" : "XYZ",
        );
        elbow.rotation.x = 0.97 + 0.43 * run - 0.105 * s;

        if (isBlade) {
          const swordHand = s === 1;
          if (isSlam) {
            // Overhead raise during windup -> fierce downward cleave through plunge & landing.
            const downSlash = plunging ? 1 : extend;
            arm.rotation.x = swordHand
              ? MathUtils.lerp(2.75, 0.45, downSlash) * weight + arm.rotation.x * (1 - weight)
              : MathUtils.lerp(2.35, 0.15, downSlash) * weight + arm.rotation.x * (1 - weight);
            arm.rotation.z = s * (0.14 + 0.28 * downSlash);
            arm.rotation.y = 0;
            elbow.rotation.x = swordHand
              ? MathUtils.lerp(0.85, 0.25, downSlash)
              : MathUtils.lerp(1.1, 0.6, downSlash);
          } else if (launchPose > 0) {
            // Smoothly blend from draw into low coiled crouch -> explosive skyward uppercut slash.
            const sweepX = swordHand
              ? arm.rotation.x * (1 - weight) + (1.42 * weight + 0.38 * extend)
              : arm.rotation.x * (1 - weight) - 0.3 * weight + 0.4 * load;
            const launchArmX = swordHand
              ? arm.rotation.x * (1 - weight) + (-0.35 * load + 2.75 * extend)
              : arm.rotation.x * (1 - weight) - 0.45 * weight;
            const sweepZ = swordHand
              ? 0.58 + side * (0.98 * extend - 0.72 * load)
              : -0.48 - 0.32 * extend;
            const launchArmZ = swordHand
              ? 0.22 - 0.55 * load + 0.35 * extend
              : -0.35 - 0.25 * extend;
            const sweepY = swordHand ? -twist * 0.72 + side * (0.72 * extend - 0.8 * load) : 0;
            const launchArmY = swordHand ? -0.45 * load + 0.2 * extend : 0;
            const sweepElbow = swordHand ? 0.48 + 0.68 * load - 0.34 * extend : 1.18;
            const launchElbow = swordHand ? 1.25 - 0.9 * extend : 1.1;
            arm.rotation.x = MathUtils.lerp(sweepX, launchArmX, launchPose);
            arm.rotation.z = MathUtils.lerp(sweepZ, launchArmZ, launchPose);
            arm.rotation.y = MathUtils.lerp(sweepY, launchArmY, launchPose);
            elbow.rotation.x = MathUtils.lerp(sweepElbow, launchElbow, launchPose);
          } else if (isSpin) {
            // Wide horizontal 360-degree Iai whirlwind hold.
            arm.rotation.x = swordHand
              ? (secondPass ? 1.16 : 1.48) * weight + arm.rotation.x * (1 - weight)
              : -0.35 * weight;
            arm.rotation.z = swordHand ? 1.25 * extend - 0.45 * load : -0.62 * extend;
            arm.rotation.y = swordHand ? 0.55 * extend - 0.6 * load : 0;
            elbow.rotation.x = swordHand ? 0.22 + 0.55 * load : 1.05;
          } else {
            // Return cuts start on the opposite shoulder. Vary the cutting plane
            // on the second pass without changing the move's hit volume.
            arm.rotation.x = swordHand
              ? arm.rotation.x * (1 - weight) + (1.42 * weight + 0.38 * extend)
              : arm.rotation.x * (1 - weight) - 0.3 * weight + 0.4 * load;
            arm.rotation.z = swordHand
              ? 0.58 + side * (0.98 * extend - 0.72 * load)
              : -0.48 - 0.32 * extend;
            arm.rotation.y = swordHand ? -twist * 0.72 + side * (0.72 * extend - 0.8 * load) : 0;
            if (swordHand) arm.rotation.x += side * (secondPass ? -0.38 : 0.2) * (extend - load);
            elbow.rotation.x = swordHand ? 0.48 + 0.68 * load - 0.34 * extend : 1.18;
          }
        } else if (drawn) {
          // Persistent low samurai ready / chambara trailing-blade run posture.
          if (s === 1) {
            arm.rotation.x = -0.45 - 0.42 * run + breath * 0.02;
            arm.rotation.z = 0.36 + 0.16 * run + 0.14 * airBlend;
            arm.rotation.y = -0.22;
            elbow.rotation.x = 0.35 + 0.15 * run;
          } else {
            arm.rotation.x = 0.2 * (1 - run) - 0.15 * run + breath * 0.02;
            arm.rotation.z = -0.26 - 0.12 * run - 0.14 * airBlend;
            arm.rotation.y = 0.18 * (1 - run);
            elbow.rotation.x = 1.25 - 0.18 * run;
          }
        } else if (isGun) {
          const shootingArm = gun.heavy || s === gun.side;
          if (gun.phase === "charge") {
            arm.rotation.x = 1.25;
            arm.rotation.z = s * 0.18;
            arm.rotation.y = 0;
            elbow.rotation.x = 0.55;
          } else if (shootingArm) {
            arm.rotation.x = 1.56 + gunRecoil * (gun.heavy ? 0.36 : 0.24);
            arm.rotation.z = s * (gun.split ? 0.44 : gun.heavy ? 0.14 : 0.06);
            arm.rotation.y = gunAimDelta * 0.35;
            elbow.rotation.x = 0.08 + gunRecoil * 0.18;
          } else {
            arm.rotation.x = 0.85;
            arm.rotation.z = s * 0.24;
            arm.rotation.y = 0;
            elbow.rotation.x = 0.92;
          }
        } else if (gunDrawn) {
          arm.rotation.x = 0.22 - 0.18 * run + breath * 0.02;
          arm.rotation.z = s * (0.28 + 0.08 * run);
          arm.rotation.y = 0;
          elbow.rotation.x = 0.88 - 0.12 * run;
        } else if (isFistSlam) {
          // Fist-first meteor dive -> 3-point superhero ground-punch impact crouch.
          const downPunch = plunging ? 1 : extend;
          const slamHand = s === 1;
          arm.rotation.x = slamHand
            ? MathUtils.lerp(2.4, 0.32, downPunch) * weight + arm.rotation.x * (1 - weight)
            : MathUtils.lerp(-0.55, -0.92, downPunch) * weight + arm.rotation.x * (1 - weight);
          arm.rotation.z = slamHand ? 0.16 : -0.72 * downPunch;
          arm.rotation.y = 0;
          elbow.rotation.x = slamHand ? MathUtils.lerp(1.15, 0.15, downPunch) : 0.9;
        } else if (isAirKnee) {
          // Arms whip back to drive the rising flying knee forward.
          arm.rotation.x = arm.rotation.x * (1 - weight) - 0.82 * extend + 0.45 * load;
          arm.rotation.z = s * (0.42 + 0.32 * extend);
          arm.rotation.y = -twist * 0.4;
          elbow.rotation.x = 1.05 + 0.35 * extend;
        } else {
          const active = s === side;
          const reachArm = active ? extend : 0;
          arm.rotation.x =
            arm.rotation.x * (1 - weight) + (active ? -0.72 : 0.34) * weight + 2.56 * reachArm;
          arm.rotation.z += s * (0.4 * load - 0.25 * reachArm);
          arm.rotation.y = -twist * (hook ? 0.65 : 0.88);
          elbow.rotation.x += weight * 1.02 - 1.88 * reachArm;
          if (secondPass && active) {
            arm.rotation.x += (c.index === 0 ? -0.36 : 0.14) * reachArm;
            arm.rotation.z += side * 0.23 * wind;
          }
          if (hook && active) {
            arm.rotation.z += side * (0.7 * wind + 0.25 * extend);
            arm.rotation.x -= 0.32 * extend;
            elbow.rotation.x += 0.69 * extend;
          }
        }
        if (rush > 0) {
          const lead = isBlade ? s === -1 : s !== side;
          arm.rotation.x = MathUtils.lerp(arm.rotation.x, lead ? 1.25 : -0.92, rush);
          elbow.rotation.x = MathUtils.lerp(elbow.rotation.x, lead ? 0.68 : 0.9, rush);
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
      root.rotation.y =
        body.yaw +
        comboBlend.apply(
          c.frame - c.descentStart,
          Math.max(1, move.startup - c.descentStart),
          spin,
        );
      scarf(time, run + rush + airBlend * 0.65, turn, torso.rotation.y);
    },
  };
}
