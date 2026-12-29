import { CircleGeometry, Group, Mesh, MeshBasicMaterial, RingGeometry, type Scene } from "three";
import type { State } from "../sim/game";
import { joint, tailor } from "./parts";

export function createDummy(scene: Scene) {
  const root = new Group(),
    bag = joint(root, 0, 0.28);
  const { band, shape, finish } = tailor();
  const ink = "#211f29",
    gold = "#ffb438",
    paper = "#ffe5b3",
    hide = "#a94527";
  shape(
    root,
    ink,
    [
      [0, 0.41, 0.41],
      [0.09, 0.42, 0.42],
      [0.17, 0.32, 0.32],
    ],
    16,
  );
  band(root, gold, 0.106, 0.406, 0.406, 0.026);
  band(root, ink, 0.28, 0.11, 0.11, 0.25);
  band(bag, ink, 0.24, 0.087, 0.087, 0.42);
  for (let i = 0; i < 6; i++) band(bag, paper, 0.1 + i * 0.051, 0.126, 0.126, 0.026);
  shape(
    bag,
    hide,
    [
      [0.335, 0.18, 0.18],
      [0.43, 0.25, 0.24],
      [0.89, 0.32, 0.3],
      [1.19, 0.32, 0.3],
      [1.26, 0.22, 0.21],
    ],
    16,
  );
  band(bag, ink, 0.45, 0.27, 0.26, 0.081);
  band(bag, gold, 0.51, 0.27, 0.26, 0.032);
  band(bag, ink, 1.24, 0.3, 0.28, 0.08);
  shape(
    bag,
    paper,
    [
      [1.27, 0.13, 0.12],
      [1.35, 0.19, 0.18],
      [1.59, 0.185, 0.18],
      [1.65, 0.14, 0.13],
    ],
    12,
  );
  band(bag, ink, 1.49, 0.202, 0.195, 0.108, 0, 0);
  for (const s of [-1, 1]) band(bag, gold, 1.49, 0.037, 0.018, 0.033, s * 0.077, 0.182);
  const guards = [-1, 1].map((s) => {
    const pad = joint(bag, s * 0.302, 0.99);
    band(pad, ink, 0, 0.09, 0.095, 0.36);
    band(pad, paper, 0.155, 0.104, 0.108, 0.24, 0, 0.05);
    band(pad, gold, 0.075, 0.112, 0.117, 0.046, 0, 0.05);
    return { s, pad };
  });
  finish();
  for (const [i, color] of [ink, paper, hide, paper].entries()) {
    const ring = new Mesh(
      new RingGeometry(0, 0.22 - i * 0.055, 32),
      new MeshBasicMaterial({ color }),
    );
    ring.position.set(0, 0.962, 0.305 + i * 0.003);
    bag.add(ring);
  }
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
  shadow.position.y = 0.02;
  root.add(shadow);
  scene.add(root);
  return (target: State["dummy"], x: number, y: number, z: number, visible: boolean) => {
    root.visible = visible;
    if (!visible) return;
    root.position.set(x, y, z);
    root.rotation.y = target.yaw;
    const air = 1 / (1 + Math.max(0, y) * 0.35);
    shadow.position.y = 0.02 - y;
    shadow.scale.set(air, air, 1);
    shadow.material.opacity = 0.22 * air;
    const duration = target.recoilDuration;
    const elapsed = duration - target.recoil;
    const decay = target.recoil / Math.max(1, duration);
    const buckle = Math.max(0, 1 - elapsed / 4) * decay;
    bag.scale.y = 1 - buckle * duration * 0.004;
    const lift = Math.min(1, Math.max(0, y) / 0.25);
    const airTilt =
      lift * (-Math.min(0.45, y * 0.16) + Math.max(-0.22, Math.min(0.22, target.vy * 0.025)));
    bag.rotation.x =
      -target.recoil * 0.027 * Math.min(1, (elapsed + 0.4) / 3) +
      0.12 * Math.sin(elapsed * 0.6) * decay +
      airTilt;
    bag.rotation.y = target.twist * decay * Math.min(1, (elapsed + 1) / 3);
    bag.rotation.z = target.twist * decay * 0.24;
    for (const { pad, s } of guards) {
      pad.rotation.z = -s * (target.guardDown ? 2.45 : 0.16);
      pad.rotation.x = target.guardDown ? 0.12 : 0.86;
    }
  };
}
