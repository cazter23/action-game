import {
  CanvasTexture,
  CircleGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  type PerspectiveCamera,
  PlaneGeometry,
  RingGeometry,
  type Scene,
  SRGBColorSpace,
} from "three";
import type { EventBus, GameEvents } from "../events";
import type { Impact } from "../sim/combat";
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

// Paint each burst once. The cutout faces the camera at the point of contact.
function printBurst(word: string, heavy: boolean) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Missing burst canvas");
  ctx.translate(256, 256);
  for (let i = 0; i < 28; i++) {
    ctx.rotate(Math.PI / 14);
    const length = 100 + 144 * (0.5 + 0.5 * Math.sin(i * 13.7));
    ctx.fillStyle = ["#251d24", heavy ? "#ff4816" : "#ffb621", "#fff5ca"][i % 3] ?? "#fff";
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(75, -9);
    ctx.lineTo(length, 0);
    ctx.lineTo(75, 10);
    ctx.fill();
  }
  // Tapered brush marks and flecks just outside the star.
  ctx.fillStyle = "#1c141b";
  for (let i = 0; i < 46; i++) {
    const a = i * 2.4,
      r = 132 + 110 * Math.sin(i * 5.27) ** 2;
    ctx.beginPath();
    ctx.ellipse(
      Math.cos(a) * r,
      Math.sin(a) * r,
      2 + (i % 6) ** 1.5,
      1 + (i % 4),
      a,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  ctx.rotate(-0.19);
  ctx.transform(1, 0, -0.2, 1, 0, 0);
  ctx.font = "1000 93px Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  ctx.lineWidth = 17;
  ctx.strokeStyle = "#19151c";
  ctx.fillStyle = "#fff0b7";
  ctx.strokeText(word, 0, 23, 350);
  ctx.fillText(word, 0, 23, 350);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function createImpact(scene: Scene, bus: EventBus<GameEvents>) {
  const textures = [
    printBurst("PAK!", false),
    printBurst("WHAM!", true),
    printBurst("BREAK!", true),
  ];
  const streaks = new Group();
  const stroke = new PlaneGeometry(1, 1);
  const black = new MeshBasicMaterial({ color: "#1e161a" });
  const gold = new MeshBasicMaterial({ color: "#ffbd35" });
  for (let i = 0; i < 12; i++) {
    const line = new Mesh(stroke, i % 3 ? black : gold);
    line.position.set(i * 0.042, Math.sin(5 * i) * 0.57, 0);
    line.scale.set(0.22 + (i % 5) * 0.15, 0.009 + (i % 3) * 0.009, 1);
    line.rotation.z = line.position.y * 0.6;
    streaks.add(line);
  }

  scene.add(streaks);
  const burst = new Mesh(
    new PlaneGeometry(1, 1),
    new MeshBasicMaterial({ transparent: true, depthWrite: false, depthTest: false }),
  );
  burst.renderOrder = 10;
  burst.layers.set(1);
  scene.add(burst);
  let hit: Impact | undefined;
  const off = bus.on("sim", (event) => {
    if (event.type === "runEnded") hit = undefined;
    if (event.type !== "impact") return;
    if (hit && hit.tick === event.tick && (!event.brokeGuard || hit.brokeGuard)) return;
    hit = event;
    burst.material.map = textures[event.brokeGuard ? 2 : event.heavy ? 1 : 0] ?? null;
    burst.material.needsUpdate = true;
  });
  return {
    draw(camera: PerspectiveCamera, tick: number) {
      streaks.visible = burst.visible = false;
      if (!hit) return;
      const age = tick - hit.tick;
      const t = age / (hit.heavy ? 18 : 11);
      if (t >= 1) return;
      const power = hit.force;
      camera.updateMatrix();
      const lateral = hit.dx * camera.matrix.elements[0] + hit.dz * camera.matrix.elements[2];
      const direction = Math.abs(lateral) > 0.18 ? Math.sign(lateral) : hit.side;
      const kick = power * Math.cos(age * 0.71) * (1 - t) ** 4;
      camera.translateX(-direction * 0.08 * kick);
      camera.translateY(-0.042 * kick);
      camera.translateZ(-0.21 * kick);
      camera.rotateZ(-0.014 * direction * kick);
      streaks.visible = t < 0.6;
      streaks.quaternion.copy(camera.quaternion);
      streaks.position.set(hit.x, 1.42 + hit.y, hit.z);
      streaks.translateX(direction * (0.21 + t * 0.98) * power);
      streaks.scale.set(direction * power * (1 - t), power * (0.8 + t), 1);
      burst.visible = true;
      burst.quaternion.copy(camera.quaternion);
      burst.position.set(hit.x, 1.42 + hit.y + t * 0.54, hit.z);
      burst.translateX(direction * (0.43 + t * 0.36) * power);
      burst.scale.setScalar((1.28 + t * 0.42) * Math.max(0.9, power));
      burst.material.opacity = Math.min(1, 3 * (1 - t));
    },
    flash(tick: number) {
      return hit?.heavy && tick - hit.tick < 2;
    },
    dispose() {
      off();
      for (const texture of textures) texture.dispose();
      burst.material.map = null;
    },
  };
}
