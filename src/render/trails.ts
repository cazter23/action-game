import {
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  RingGeometry,
  type Scene,
  SRGBColorSpace,
  Vector3,
} from "three";
import type { EventBus, GameEvents } from "../events";
import type { Motion } from "../sim/movement";
import type { TrailStyle } from "../sim/weapons";

function paintSlashTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Missing slash canvas");

  // Tapered vermilion brush smear with hot inner edge and sumi-e ink outer rim.
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0.0, "rgba(255, 242, 190, 0)");
  grad.addColorStop(0.18, "rgba(255, 240, 184, 0.85)");
  grad.addColorStop(0.36, "rgba(255, 134, 24, 0.96)");
  grad.addColorStop(0.66, "rgba(255, 52, 16, 1)");
  grad.addColorStop(0.84, "rgba(24, 18, 26, 1)");
  grad.addColorStop(0.93, "rgba(24, 18, 26, 0.92)");
  grad.addColorStop(1.0, "rgba(24, 18, 26, 0)");

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, 96);
  ctx.quadraticCurveTo(180, 14, 512, 10);
  ctx.lineTo(512, 118);
  ctx.quadraticCurveTo(220, 112, 0, 102);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // Dry-brush streaks along the vermilion body.
  ctx.fillStyle = "#18121a";
  for (let i = 0; i < 16; i++) {
    const x = 32 + i * 28;
    const y = 84 + Math.sin(i * 2.1) * 14;
    ctx.beginPath();
    ctx.ellipse(x, y, 24 + (i % 5) * 9, 2.5 + (i % 3) * 1.4, -0.05, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp bright highlight streak near the leading cutting edge.
  ctx.fillStyle = "rgba(255, 246, 206, 0.9)";
  ctx.beginPath();
  ctx.moveTo(180, 44);
  ctx.quadraticCurveTo(360, 26, 510, 24);
  ctx.lineTo(510, 38);
  ctx.quadraticCurveTo(360, 40, 180, 50);
  ctx.closePath();
  ctx.fill();

  // Ink droplets flung off the outer curve.
  ctx.fillStyle = "#161119";
  for (let i = 0; i < 28; i++) {
    const x = 44 + ((i * 73) % 452);
    const y = 104 + (i % 5) * 4.5;
    ctx.beginPath();
    ctx.ellipse(x, y, 3 + (i % 5) * 2.4, 1.4 + (i % 3) * 0.9, -0.18, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function paintShockwaveTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Missing shockwave canvas");
  ctx.translate(128, 128);
  for (let i = 0; i < 24; i++) {
    ctx.rotate(Math.PI / 12);
    ctx.fillStyle = i % 2 ? "#ff3b14" : "#18131b";
    ctx.beginPath();
    ctx.moveTo(74, -5);
    ctx.lineTo(116 + (i % 3) * 5, 0);
    ctx.lineTo(74, 5);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(0, 0, 92, 0, Math.PI * 2);
  ctx.lineWidth = 18;
  ctx.strokeStyle = "#ff4518";
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 102, 0, Math.PI * 2);
  ctx.lineWidth = 7;
  ctx.strokeStyle = "#18131b";
  ctx.stroke();
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function buildArcGeometry(spanRad: number, innerRatio: number, segments = 24) {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const angle = (u - 0.5) * spanRad;
    const taper = Math.sin(Math.min(1, u * 1.15) * Math.PI * 0.65);
    const outerR = 1;
    const innerR = outerR - (1 - innerRatio) * (0.28 + 0.72 * taper);
    const sx = -Math.sin(angle);
    const cz = -Math.cos(angle);
    positions.push(sx * innerR, 0, cz * innerR);
    positions.push(sx * outerR, 0, cz * outerR);
    uvs.push(u, 0, u, 1);
    if (i < segments) {
      const base = i * 2;
      indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return geometry;
}

type TrailSpec = {
  radius: number;
  roll: number;
  pitch: number;
  flip: 1 | -1;
  duration: number;
  yOffset: number;
  arc: "normal" | "wide" | "full";
  sweep: number;
};

const TRAIL_SPECS: Record<TrailStyle, TrailSpec> = {
  slash: {
    radius: 2.8,
    roll: 0.2,
    pitch: 0.04,
    flip: 1,
    duration: 10,
    yOffset: 1.12,
    arc: "normal",
    sweep: 0.75,
  },
  slashBack: {
    radius: 2.9,
    roll: -0.26,
    pitch: 0.05,
    flip: -1,
    duration: 10,
    yOffset: 1.15,
    arc: "wide",
    sweep: 0.78,
  },
  spin: {
    radius: 3.15,
    roll: 0.08,
    pitch: 0,
    flip: 1,
    duration: 14,
    yOffset: 1.12,
    arc: "full",
    sweep: 1.85,
  },
  launch: {
    radius: 2.65,
    roll: Math.PI * 0.48,
    pitch: -0.18,
    flip: 1,
    duration: 13,
    yOffset: 1.18,
    arc: "wide",
    sweep: 0.85,
  },
  slam: {
    radius: 2.65,
    roll: -Math.PI * 0.48,
    pitch: 0.25,
    flip: 1,
    duration: 13,
    yOffset: 1.15,
    arc: "wide",
    sweep: 0.8,
  },
  airSlash: {
    radius: 2.55,
    roll: 0.42,
    pitch: 0.08,
    flip: 1,
    duration: 9,
    yOffset: 1.12,
    arc: "normal",
    sweep: 0.68,
  },
  airSlashBack: {
    radius: 2.65,
    roll: -0.46,
    pitch: -0.08,
    flip: -1,
    duration: 9,
    yOffset: 1.15,
    arc: "normal",
    sweep: 0.72,
  },
  airFinish: {
    radius: 2.9,
    roll: 0.6,
    pitch: 0.12,
    flip: 1,
    duration: 12,
    yOffset: 1.15,
    arc: "wide",
    sweep: 0.95,
  },
};

type ActiveTrail = {
  pivot: Group;
  mesh: Mesh<BufferGeometry, MeshBasicMaterial>;
  active: boolean;
  anchored: boolean;
  tick: number;
  spec: TrailSpec;
  yaw: number;
  x: number;
  y: number;
  z: number;
};

export function createTrails(scene: Scene, bus: EventBus<GameEvents>) {
  const slashTexture = paintSlashTexture();
  const shockTexture = paintShockwaveTexture();
  const normalArc = buildArcGeometry(Math.PI * 0.98, 0.56);
  const wideArc = buildArcGeometry(Math.PI * 1.28, 0.46);
  const fullArc = buildArcGeometry(Math.PI * 1.92, 0.48, 36);

  const pool: ActiveTrail[] = [];
  for (let i = 0; i < 3; i++) {
    const pivot = new Group();
    const material = new MeshBasicMaterial({
      map: slashTexture,
      transparent: true,
      opacity: 0,
      side: DoubleSide,
      depthWrite: false,
    });
    const mesh = new Mesh(normalArc, material);
    mesh.layers.set(1);
    mesh.renderOrder = 6;
    pivot.visible = false;
    pivot.add(mesh);
    scene.add(pivot);
    pool.push({
      pivot,
      mesh,
      active: false,
      anchored: false,
      tick: 0,
      spec: TRAIL_SPECS.slash,
      yaw: 0,
      x: 0,
      y: 0,
      z: 0,
    });
  }

  const shockMaterial = new MeshBasicMaterial({
    map: shockTexture,
    transparent: true,
    opacity: 0,
    side: DoubleSide,
    depthWrite: false,
  });
  const shockwave = new Mesh(new RingGeometry(0.05, 1, 32), shockMaterial);
  shockwave.rotation.x = -Math.PI / 2;
  shockwave.layers.set(1);
  shockwave.renderOrder = 5;
  shockwave.visible = false;
  scene.add(shockwave);

  // Cyan kick-off ring for DMC Enemy Step mid-air jumps.
  const stepRingMaterial = new MeshBasicMaterial({
    color: "#22ecff",
    transparent: true,
    opacity: 0,
    side: DoubleSide,
    depthWrite: false,
  });
  const stepRing = new Mesh(new RingGeometry(0.45, 0.72, 24), stepRingMaterial);
  stepRing.rotation.x = -Math.PI / 2;
  stepRing.layers.set(1);
  stepRing.renderOrder = 6;
  stepRing.visible = false;
  scene.add(stepRing);

  let nextSlot = 0;
  let shockTick = -100;
  let shockX = 0;
  let shockZ = 0;
  let stepRingTick = -100;
  let stepX = 0;
  let stepY = 0;
  let stepZ = 0;

  // Pooled cyan-and-cream tracer beams + comic muzzle flash stars for gun shots.
  const tracerGeom = new PlaneGeometry(1, 1);
  const muzzleGeom = new RingGeometry(0.03, 0.22, 4);
  const upAxis = new Vector3(0, 1, 0);
  const shotDir = new Vector3();
  type ActiveTracer = {
    beamA: Mesh<PlaneGeometry, MeshBasicMaterial>;
    beamB: Mesh<PlaneGeometry, MeshBasicMaterial>;
    muzzle: Mesh<RingGeometry, MeshBasicMaterial>;
    pivot: Group;
    active: boolean;
    tick: number;
    duration: number;
    heavy: boolean;
    length: number;
  };
  const tracers: ActiveTracer[] = [];
  for (let i = 0; i < 6; i++) {
    const pivot = new Group();
    pivot.visible = false;
    const matA = new MeshBasicMaterial({
      color: "#22ecff",
      transparent: true,
      opacity: 0,
      side: DoubleSide,
      depthWrite: false,
    });
    const matB = new MeshBasicMaterial({
      color: "#fff4d0",
      transparent: true,
      opacity: 0,
      side: DoubleSide,
      depthWrite: false,
    });
    const beamA = new Mesh(tracerGeom, matA);
    beamA.layers.set(1);
    beamA.renderOrder = 6;
    const beamB = new Mesh(tracerGeom, matB);
    beamB.rotation.y = Math.PI / 2;
    beamB.layers.set(1);
    beamB.renderOrder = 7;
    pivot.add(beamA, beamB);
    scene.add(pivot);

    const muzzleMat = new MeshBasicMaterial({
      color: "#fff2c2",
      transparent: true,
      opacity: 0,
      side: DoubleSide,
      depthWrite: false,
    });
    const muzzle = new Mesh(muzzleGeom, muzzleMat);
    muzzle.visible = false;
    muzzle.layers.set(1);
    muzzle.renderOrder = 8;
    scene.add(muzzle);

    tracers.push({
      beamA,
      beamB,
      muzzle,
      pivot,
      active: false,
      tick: -100,
      duration: 6,
      heavy: false,
      length: 1,
    });
  }
  let nextTracer = 0;

  const off = bus.on("sim", (event) => {
    if (event.type === "runEnded") {
      for (const entry of pool) {
        entry.active = false;
        entry.pivot.visible = false;
      }
      for (const tr of tracers) {
        tr.active = false;
        tr.pivot.visible = false;
        tr.muzzle.visible = false;
      }
      shockTick = -100;
      shockwave.visible = false;
      stepRingTick = -100;
      stepRing.visible = false;
      return;
    }
    if (event.type === "shot" && !event.dry) {
      const tr = tracers[nextTracer];
      nextTracer = (nextTracer + 1) % tracers.length;
      if (!tr) return;
      shotDir.set(event.toX - event.fromX, event.toY - event.fromY, event.toZ - event.fromZ);
      const len = Math.max(0.25, shotDir.length());
      shotDir.divideScalar(len);
      tr.active = true;
      tr.tick = event.tick;
      tr.heavy = event.heavy;
      tr.duration = event.heavy ? 9 : 6;
      tr.length = len;
      tr.pivot.position.set(
        (event.fromX + event.toX) * 0.5,
        (event.fromY + event.toY) * 0.5,
        (event.fromZ + event.toZ) * 0.5,
      );
      tr.pivot.quaternion.setFromUnitVectors(upAxis, shotDir);
      tr.beamA.material.color.set(event.heavy ? "#ff5a22" : "#22ecff");
      tr.muzzle.position.set(event.fromX, event.fromY, event.fromZ);
      tr.muzzle.rotation.set(0, Math.atan2(shotDir.x, shotDir.z), (event.tick % 4) * 0.4);
      tr.muzzle.material.color.set(event.heavy ? "#ffcb42" : "#fff2c2");
      return;
    }
    if (event.type === "swing" && event.trail) {
      const entry = pool[nextSlot];
      nextSlot = (nextSlot + 1) % pool.length;
      if (!entry) return;
      const spec = TRAIL_SPECS[event.trail];
      entry.active = true;
      entry.anchored = false;
      entry.tick = event.tick;
      entry.spec = spec;
      entry.mesh.geometry =
        spec.arc === "full" ? fullArc : spec.arc === "wide" ? wideArc : normalArc;
      return;
    }
    if (event.type === "enemyStep") {
      stepRingTick = event.tick;
      stepX = event.x;
      stepY = event.y;
      stepZ = event.z;
      return;
    }
    if (
      (event.type === "bounce" ||
        (event.type === "impact" && (event.reaction === "slam" || event.kill))) &&
      event.tick !== shockTick
    ) {
      shockTick = event.tick;
      shockX = event.x;
      shockZ = event.z;
    }
  });

  return {
    draw(pose: Motion, tick: number) {
      for (const entry of pool) {
        if (!entry.active) continue;
        const age = tick - entry.tick;
        const t = age / entry.spec.duration;
        if (t < 0 || t >= 1) {
          entry.active = false;
          entry.pivot.visible = false;
          continue;
        }
        if (!entry.anchored || age <= 2) {
          entry.anchored = true;
          entry.x = pose.x;
          entry.y = pose.y;
          entry.z = pose.z;
          entry.yaw = pose.yaw;
        }
        const s = entry.spec;
        entry.pivot.visible = true;
        entry.pivot.position.set(entry.x, entry.y + s.yOffset, entry.z);
        entry.pivot.rotation.set(0, entry.yaw, 0);
        entry.mesh.rotation.set(
          s.pitch,
          s.flip * (-s.sweep * 0.45 + Math.min(1, t * 2.1) * s.sweep),
          s.roll,
          "YXZ",
        );
        const expand = 0.86 + 0.18 * Math.min(1, t * 2.2);
        entry.mesh.scale.set(s.flip * s.radius * expand, 1, s.radius * expand);
        entry.mesh.material.opacity = t < 0.22 ? Math.min(1, t / 0.12) : (1 - t) ** 1.4;
      }

      const shockAge = tick - shockTick;
      const st = shockAge / 14;
      if (st >= 0 && st < 1) {
        shockwave.visible = true;
        shockwave.position.set(shockX, 0.04, shockZ);
        const r = 0.75 + 2.45 * (1 - (1 - st) ** 2.4);
        shockwave.scale.set(r, r, 1);
        shockMaterial.opacity = (1 - st) ** 1.3;
      } else {
        shockwave.visible = false;
      }

      const stepAge = tick - stepRingTick;
      const kt = stepAge / 11;
      if (kt >= 0 && kt < 1) {
        stepRing.visible = true;
        stepRing.position.set(stepX, stepY, stepZ);
        const kr = 0.55 + 1.1 * (1 - (1 - kt) ** 2);
        stepRing.scale.set(kr, kr, 1);
        stepRingMaterial.opacity = (1 - kt) ** 1.4;
      } else {
        stepRing.visible = false;
      }

      for (const tr of tracers) {
        if (!tr.active) continue;
        const age = tick - tr.tick;
        const t = age / tr.duration;
        if (t < 0 || t >= 1) {
          tr.active = false;
          tr.pivot.visible = false;
          tr.muzzle.visible = false;
          continue;
        }
        const width = (tr.heavy ? 0.12 : 0.072) * (1 - t * 0.65);
        tr.pivot.visible = true;
        tr.beamA.scale.set(width, tr.length, 1);
        tr.beamB.scale.set(width * 0.55, tr.length, 1);
        tr.beamA.material.opacity = (1 - t) ** 1.1;
        tr.beamB.material.opacity = (1 - t) ** 1.05;
        const muzzleT = age / (tr.heavy ? 5 : 3);
        if (muzzleT < 1) {
          tr.muzzle.visible = true;
          const ms = (tr.heavy ? 1.55 : 0.95) * (0.7 + muzzleT * 0.8);
          tr.muzzle.scale.setScalar(ms);
          tr.muzzle.material.opacity = 1 - muzzleT;
        } else {
          tr.muzzle.visible = false;
        }
      }
    },
    dispose() {
      off();
      normalArc.dispose();
      wideArc.dispose();
      fullArc.dispose();
      tracerGeom.dispose();
      muzzleGeom.dispose();
      slashTexture.dispose();
      shockTexture.dispose();
      stepRing.geometry.dispose();
      stepRingMaterial.dispose();
      for (const entry of pool) entry.mesh.material.map = null;
      for (const tr of tracers) {
        tr.beamA.material.dispose();
        tr.beamB.material.dispose();
        tr.muzzle.material.dispose();
      }
      shockMaterial.map = null;
    },
  };
}
