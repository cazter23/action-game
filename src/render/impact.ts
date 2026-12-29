import {
  CanvasTexture,
  Group,
  Mesh,
  MeshBasicMaterial,
  type PerspectiveCamera,
  PlaneGeometry,
  type Scene,
  SRGBColorSpace,
} from "three";
import type { EventBus, GameEvents } from "../events";
import type { Impact } from "../sim/combat";

// Paint each burst once. The cutout faces the camera at the point of contact.
function printBurst(word: string, accent: string, inkBg = false) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Missing burst canvas");
  ctx.translate(256, 256);
  for (let i = 0; i < 28; i++) {
    ctx.rotate(Math.PI / 14);
    const length = 100 + 144 * (0.5 + 0.5 * Math.sin(i * 13.7));
    ctx.fillStyle = ["#251d24", accent, inkBg ? "#ffecd0" : "#fff5ca"][i % 3] ?? "#fff";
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
  const textures = {
    pak: printBurst("PAK!", "#ffb621"),
    wham: printBurst("WHAM!", "#ff4816"),
    break: printBurst("BREAK!", "#ff4816"),
    bounce: printBurst("BOUNCE!", "#ffb621", true),
    slash: printBurst("SLASH!", "#ff4816", true),
    rise: printBurst("RISE!", "#22ecff", true),
    cleave: printBurst("CLEAVE!", "#ff3510", true),
    snap: printBurst("SNAP!", "#22ecff", true),
    bang: printBurst("BANG!", "#ffb621", true),
    ko: printBurst("K.O.!", "#ff3510", true),
  };
  const streaks = new Group();
  const stroke = new PlaneGeometry(1, 1);
  const black = new MeshBasicMaterial({ color: "#1e161a" });
  const gold = new MeshBasicMaterial({ color: "#ffbd35" });
  const vermilion = new MeshBasicMaterial({ color: "#ff4215" });
  const cyan = new MeshBasicMaterial({ color: "#22ecff" });
  const cream = new MeshBasicMaterial({ color: "#fff3cc" });
  const streakLines: Mesh<PlaneGeometry, MeshBasicMaterial>[] = [];
  for (let i = 0; i < 12; i++) {
    const line = new Mesh(stroke, i % 3 ? black : gold);
    line.position.set(i * 0.042, Math.sin(5 * i) * 0.57, 0);
    line.scale.set(0.22 + (i % 5) * 0.15, 0.009 + (i % 3) * 0.009, 1);
    line.rotation.z = line.position.y * 0.6;
    streaks.add(line);
    streakLines.push(line);
  }
  scene.add(streaks);

  // Sharp diagonal razor-cut flash lines reserved for Katana/Blade impacts.
  const slashCuts = new Group();
  const cutBack = new Mesh(stroke, black);
  cutBack.position.set(0, 0, -0.01);
  cutBack.scale.set(2.35, 0.11, 1);
  const cutRim = new Mesh(stroke, vermilion);
  cutRim.scale.set(2.2, 0.072, 1);
  const cutCore = new Mesh(stroke, cream);
  cutCore.position.set(0, 0, 0.01);
  cutCore.scale.set(2.05, 0.028, 1);
  const cutCross = new Mesh(stroke, vermilion);
  cutCross.position.set(0, 0, 0.015);
  cutCross.rotation.z = Math.PI * 0.42;
  cutCross.scale.set(0.85, 0.026, 1);
  slashCuts.add(cutBack, cutRim, cutCore, cutCross);
  for (const child of slashCuts.children) child.layers.set(1);
  slashCuts.visible = false;
  scene.add(slashCuts);

  const burst = new Mesh(
    new PlaneGeometry(1, 1),
    new MeshBasicMaterial({ transparent: true, depthWrite: false, depthTest: false }),
  );
  burst.renderOrder = 10;
  burst.layers.set(1);
  scene.add(burst);
  let hit: Impact | undefined;

  function pickTexture(event: Impact) {
    if (event.kill) return textures.ko;
    if (event.bounced) return textures.bounce;
    if (event.brokeGuard) return textures.break;
    if (event.feel === "shot") return event.heavy ? textures.bang : textures.snap;
    if (event.feel === "blade") {
      if (event.reaction === "launch") return textures.rise;
      if (event.reaction === "slam" || event.heavy || event.force >= 1.25) return textures.cleave;
      return textures.slash;
    }
    return event.heavy ? textures.wham : textures.pak;
  }

  const off = bus.on("sim", (event) => {
    if (event.type === "runEnded") hit = undefined;
    if (event.type !== "impact") return;
    if (hit && hit.tick === event.tick && !event.kill && (!event.brokeGuard || hit.brokeGuard))
      return;
    hit = event;
    const accent =
      event.kill || event.feel === "blade" ? vermilion : event.feel === "shot" ? cyan : gold;
    for (let i = 0; i < streakLines.length; i++) {
      const line = streakLines[i];
      if (line) line.material = i % 3 ? black : accent;
    }
    burst.material.map = pickTexture(event);
    burst.material.needsUpdate = true;
  });
  return {
    draw(camera: PerspectiveCamera, tick: number) {
      streaks.visible = slashCuts.visible = burst.visible = false;
      if (!hit) return;
      const isBlade = hit.feel === "blade";
      const isShot = hit.feel === "shot";
      const kill = !!hit.kill;
      const strong = kill || hit.heavy || hit.force >= 1.25;
      const age = tick - hit.tick;
      const t = age / (kill ? 26 : strong ? 18 : isShot ? 9 : isBlade ? 12 : 14);
      if (t >= 1) return;
      const power = hit.force;
      camera.updateMatrix();
      const lateral = hit.dx * camera.matrix.elements[0] + hit.dz * camera.matrix.elements[2];
      const direction = Math.abs(lateral) > 0.18 ? Math.sign(lateral) : hit.side;
      const kick = power * Math.cos(age * (kill ? 0.45 : 0.54)) * (1 - t) ** (kill ? 2.6 : 4);
      if (kill) {
        camera.translateZ(-0.28 * (1 - t) ** 1.8);
      }
      if (isBlade) {
        if (hit.reaction === "slam") {
          camera.translateY(-0.12 * kick);
          camera.translateZ(-0.14 * kick);
          camera.rotateZ(-0.016 * direction * kick);
        } else {
          camera.translateX(-direction * 0.11 * kick);
          camera.translateY(-0.02 * kick);
          camera.translateZ(-0.07 * kick);
          camera.rotateZ(-0.022 * direction * kick);
        }
        slashCuts.visible = t < 0.72;
        slashCuts.quaternion.copy(camera.quaternion);
        slashCuts.position.set(hit.x, 1.38 + hit.y, hit.z);
        const angle =
          hit.reaction === "launch"
            ? Math.PI * 0.42
            : hit.reaction === "slam"
              ? -Math.PI * 0.45
              : direction * hit.side * 0.58;
        slashCuts.rotateZ(angle);
        const stretch = (0.75 + t * 0.95) * Math.max(0.9, power) * (kill ? 1.25 : 1);
        const thin = Math.max(0.08, (1 - t / 0.72) ** 1.3);
        slashCuts.scale.set(stretch, thin * Math.max(0.85, power), 1);
      }
      if (!isBlade || kill) {
        if (!isBlade) {
          camera.translateX(-direction * 0.08 * kick);
          camera.translateY(-0.042 * kick);
          camera.translateZ(-0.21 * kick);
          camera.rotateZ(-0.014 * direction * kick);
        }
        streaks.visible = t < (kill ? 0.75 : 0.6);
        streaks.quaternion.copy(camera.quaternion);
        streaks.position.set(hit.x, 1.42 + hit.y, hit.z);
        streaks.translateX(direction * (0.21 + t * 0.98) * power);
        streaks.scale.set(direction * power * (1 - t), power * (0.8 + t), 1);
      }
      burst.visible = true;
      burst.quaternion.copy(camera.quaternion);
      burst.position.set(hit.x, 1.42 + hit.y + t * 0.54, hit.z);
      burst.translateX(direction * (0.43 + t * 0.36) * power);
      burst.scale.setScalar((1.22 + t * 0.4) * Math.max(0.88, power) * (kill ? 1.28 : 1));
      burst.material.opacity = Math.min(1, 3 * (1 - t));
    },
    flash(tick: number) {
      return (
        !!hit &&
        hit.slot !== "fists" &&
        !hit.kill &&
        (hit.brokeGuard ||
          (hit.heavy && (hit.reaction === "knockdown" || hit.reaction === "slam"))) &&
        tick - hit.tick < 2
      );
    },
    dispose() {
      off();
      for (const texture of Object.values(textures)) texture.dispose();
      black.dispose();
      gold.dispose();
      vermilion.dispose();
      cyan.dispose();
      cream.dispose();
      burst.material.map = null;
    },
  };
}
