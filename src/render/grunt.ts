import {
  CircleGeometry,
  Mesh,
  MeshBasicMaterial,
  type PerspectiveCamera,
  RingGeometry,
  type Scene,
} from "three";
import type { EventBus, GameEvents } from "../events";
import type { DefenseEvent } from "../sim/defense";
import { cueActive } from "../sim/enemies/grunt";
import type { State } from "../sim/game";
import { makeRogue } from "./rogue";

export function createGrunt(scene: Scene, bus: EventBus<GameEvents>) {
  const { root, pelvis, torso, head, limbs } = makeRogue(true);
  root.scale.set(1.19, 1.065, 1.13);
  const shadow = new Mesh(
    new CircleGeometry(0.49, 24),
    new MeshBasicMaterial({
      color: "#211f29",
      opacity: 0.28,
      transparent: true,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  shadow.layers.set(1);
  root.add(shadow);
  function ring(inner: number, sides: number) {
    const mesh = new Mesh(
      new RingGeometry(inner, 1, sides),
      new MeshBasicMaterial({ depthTest: false, depthWrite: false, transparent: true }),
    );
    mesh.layers.set(1);
    mesh.renderOrder = 8;
    scene.add(mesh);
    return mesh;
  }
  const warning = ring(0.86, 32),
    core = ring(0.55, 4),
    spark = ring(0.94, 24);
  scene.add(root);
  let feedback: DefenseEvent | undefined;
  let koTick = -1;
  const dispose = bus.on("sim", (e) => {
    if (e.type === "defense") feedback = e;
    if (e.type === "impact" && e.kill) koTick = e.tick;
    if (e.type === "runEnded") {
      feedback = undefined;
      koTick = -1;
    }
  });
  return {
    dispose,
    draw(state: State, x: number, y: number, z: number, camera: PerspectiveCamera) {
      const g = state.grunt;
      root.visible = !!g;
      warning.visible = core.visible = spark.visible = false;
      if (!g) return;
      const winding = g.phase === "windup";
      const rush = winding ? g.rush : !g.rush;
      const swing =
        g.phase === "recover"
          ? Math.max(0, 1 - (g.duration - g.timer) / 13)
          : winding
            ? Math.max(0, 1 - g.timer / 4)
            : 0;
      const load = winding ? 1 - swing : 0;
      const stagger = g.phase === "stagger" ? Math.min(1, g.timer / 10) : 0;
      const isOut = g.phase === "out";
      const koAge = isOut ? (koTick >= 0 ? Math.max(0, state.tick - koTick) : 99) : 0;
      const koAir = isOut && y > 0.06;
      const koBounce =
        isOut && !koAir && g.recoil > 0 && g.recoilDuration > 0
          ? Math.sin((g.recoil / g.recoilDuration) * Math.PI) * 0.14
          : 0;
      const fall = isOut
        ? koAir
          ? Math.min(0.82, 0.28 + koAge / 14)
          : Math.min(1, 0.35 + koAge / 12)
        : g.phase === "down"
          ? Math.min(1, (g.duration + 1 - g.timer) / 7, g.timer / 10)
          : 0;
      const stride = Math.min(1, g.stride * 16);
      const beat = Math.sin(g.distance * 3.4) * stride;
      root.position.set(x, y, z);
      root.rotation.y = g.yaw + Math.PI;
      const air = 1 / (1 + Math.max(0, y) * 0.35);
      shadow.position.y = 0.02 - y / root.scale.y;
      shadow.scale.set(air, air, 1);
      shadow.material.opacity = 0.28 * air;
      const airborne =
        g.phase === "launched" || y > 0.05
          ? Math.min(1, y / 0.6 + (g.phase === "launched" ? 0.35 : 0))
          : 0;
      const koDecay = isOut ? Math.max(0, 1 - koAge / 34) : 0;
      pelvis.position.y =
        0.87 -
        0.68 * fall * (1 - (koAir ? 0.65 : airborne)) +
        koBounce -
        0.055 * load -
        0.03 * Math.abs(beat);
      pelvis.rotation.x = 1.49 * fall * (1 - (koAir ? 0.25 : airborne));
      torso.rotation.set(
        -0.16 +
          0.57 * stagger -
          0.43 * swing -
          (rush ? 0.37 : 0.05) * load +
          0.42 * airborne +
          (isOut ? 0.55 * koDecay - koBounce * 1.4 : 0),
        -0.23 -
          0.66 * load +
          0.93 * swing +
          g.twist * (stagger + 0.35 * airborne + (isOut ? 0.65 * koDecay : 0)),
        -0.19 * stagger + (isOut ? g.twist * 0.28 * koDecay : 0),
      );
      head.rotation.set(
        -torso.rotation.x * 0.75 + (isOut ? 0.45 * koDecay : 0),
        -torso.rotation.y * 0.8,
        0,
      );
      for (const { s, arm, elbow, thigh, shin, foot } of limbs) {
        const active = s === 1;
        const koFling = isOut ? (koAir ? 1 : 0.35 + 0.65 * koDecay) : 0;
        arm.rotation.set(
          0.27 -
            0.83 * stagger +
            (active ? 1.52 * swing - 1.14 * load : 0) -
            0.75 * airborne -
            0.95 * koFling,
          active ? -0.55 * swing : 0,
          s *
            (0.28 + 0.4 * stagger + (active ? 0.83 * load : 0) + 0.55 * airborne + 0.72 * koFling),
        );
        elbow.rotation.x =
          1.76 - (active ? 1.55 * swing + 0.62 * load : 0) - 0.94 * fall - 0.35 * koFling;
        const step = s * beat;
        thigh.rotation.x =
          0.41 + s * 0.21 + 0.52 * step + 0.16 * load + 0.35 * airborne - (isOut ? 0.28 * fall : 0);
        shin.rotation.x =
          -0.8 -
          0.32 * load -
          0.38 * Math.max(0, step) -
          0.55 * airborne +
          (isOut ? 0.48 * fall : 0);
        foot.rotation.x = -thigh.rotation.x - shin.rotation.x;
      }
      if (winding) {
        const urgent = cueActive(state);
        warning.visible = core.visible = true;
        warning.position.set(x, 2.37 + y, z);
        warning.quaternion.copy(camera.quaternion);
        warning.material.color.set(g.rush ? 0xff3812 : urgent ? 0xffbe1b : 0x00dcff);
        warning.scale.setScalar(0.21 + (0.34 * g.timer) / g.duration);
        core.position.copy(warning.position);
        core.quaternion.copy(warning.quaternion);
        core.material.color.set(urgent ? 0xfff4cf : 0x231f21);
        core.scale.setScalar(urgent ? 0.19 : 0.13);
      }
      if (feedback) {
        const t = (state.tick - feedback.tick) / 15;
        if (t >= 1) return;
        spark.visible = true;
        spark.position.set(feedback.x, 1.29, feedback.z);
        spark.quaternion.copy(camera.quaternion);
        spark.scale.setScalar(0.24 + t * 1.01);
        spark.material.color.set(
          feedback.result === "hurt"
            ? 0xff3716
            : feedback.result === "parry"
              ? 0xffcf27
              : feedback.result === "block"
                ? 0xffecd3
                : 0x00edff,
        );
        spark.material.opacity = 1 - t;
        camera.translateZ((feedback.result === "hurt" ? 0.23 : -0.13) * (1 - t) ** 3);
      }
    },
  };
}
