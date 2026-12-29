import {
  AmbientLight,
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Fog,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Object3D,
  PlaneGeometry,
  QuadraticBezierCurve3,
  type Scene,
  SRGBColorSpace,
  TubeGeometry,
  Vector3,
} from "three";
import { createRng } from "../sim/game";
import type { RoomDef } from "../sim/stages";
import type { CosmeticLoadout } from "./assets";

const ink = "#242123",
  paper = "#fff0ce",
  cement = "#e0d1b8";
function print(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D texture canvas unavailable");
  draw(ctx);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function stamp(ctx: CanvasRenderingContext2D, color: string) {
  ctx.fillStyle = color;
  ctx.transform(1, 0, -0.25, 1, 0, 0);
  for (let i = -1; i <= 1; i++) ctx.fillRect(i * 53 - 20, -76, 40, 152);
}

export function buildRoom(scene: Scene, room: RoomDef, look: CosmeticLoadout) {
  const red = look.inkPaletteId === "vermilion" ? "#e3451c" : ink;
  const random = createRng(3801).next;
  scene.fog = new Fog("#ffefd2", 18, 72);
  const sky = print(8, 512, (c) => {
    const color = c.createLinearGradient(0, 0, 0, 220);
    color.addColorStop(0, "#9ec8ce");
    color.addColorStop(0.83, "#fff2d8");
    c.fillStyle = color;
    c.fillRect(0, 0, 8, 512);
  });
  scene.background = sky;
  const sun = new DirectionalLight("#fff5dd", 3.3);
  sun.position.set(-24, 15, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {
    left: -21,
    right: 21,
    top: 21,
    bottom: -21,
    near: 0.1,
    far: 70,
  });
  sun.shadow.normalBias = 0.025;
  scene.add(new AmbientLight("#fff5ed", 1.35), sun);

  // Batch the concrete, rails and distant windows into one draw per depth layer.
  const cube = new BoxGeometry();
  const matte = new MeshLambertMaterial();
  const transform = new Object3D();
  const boxes: {
    x: number;
    y: number;
    z: number;
    w: number;
    h: number;
    d: number;
    color: string;
    rotation: number;
  }[] = [];
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: string,
    rotation = 0,
  ) {
    boxes.push({ x, y, z, w, h, d, color, rotation });
  }
  function flush(shadows: boolean) {
    const batch = new InstancedMesh(cube, matte, boxes.length);
    boxes.forEach(({ x, y, z, w, h, d, color, rotation }, i) => {
      transform.position.set(x, y, z);
      transform.rotation.y = rotation;
      transform.scale.set(w, h, d);
      transform.updateMatrix();
      batch.setMatrixAt(i, transform.matrix);
      batch.setColorAt(i, new Color(color));
    });
    batch.castShadow = shadows;
    batch.receiveShadow = shadows;
    scene.add(batch);
    boxes.length = 0;
    return batch;
  }

  // Stepped skyline with strip windows, roof plant and aerials.
  for (let i = 0; i < 56; i++) {
    const angle = i * 2.4,
      radius = 33 + random() * 31;
    const x = Math.sin(angle) * radius,
      z = Math.cos(angle) * radius;
    const w = 4 + random() * 6,
      h = 2 + random() * 15;
    box(x, h - 15, z, w, 30, w, "#cabda9");
    box(x, h, z, w + 0.2, 0.28, w + 0.2, ink);
    box(x, h + 0.6, z, w * 0.55, 1.2, w * 0.55, cement);
    if (i % 3 === 0) box(x, h + 2, z, 0.11, 4, 0.11, ink);
    for (let y = h - 1; y > -6; y -= 1.55) {
      box(x, y, z, w + 0.04, 0.65, w + 0.04, "#756f67");
    }
    for (let j = -1; j <= 1; j++) box(x + w * j * 0.33, h - 10, z, 0.29, 20, w + 0.12, cement);
  }
  flush(false);

  // Poured slabs, expansion joints, perimeter stripes and guard rails.
  box(0, -1.1, 0, room.width, 2, room.depth, ink);
  for (let x = -room.width / 2 + 1.5; x < room.width / 2; x += 3) {
    for (let z = -room.depth / 2 + 1.5; z < room.depth / 2; z += 3) {
      box(x, -0.08, z, 2.981, 0.16, 2.981, random() > 0.5 ? "#ebd9bd" : "#e6d4b8");
      for (const side of [-1, 1])
        box(x + 1.32, 0.002, z + 1.32 * side, 0.045, 0.004, 0.045, "#75675a");
    }
  }

  for (const s of [-1, 1]) {
    for (let i = -10; i <= 10; i += 2) {
      box(i, 0.01, 10 * s, 1.3, 0.012, 0.12, paper);
      box(10 * s, 0.01, i, 0.12, 0.012, 1.3, paper);
    }
  }
  flush(true);
  const rails = room.props.map(({ center: [x, y, z], size: [w, h, d] }) => {
    box(x, y, z, w, h, d, cement);
    const horizontal = w > d;
    const span = Math.max(w, d);
    for (let i = -span / 2; i <= span / 2; i += 2)
      box(x + (horizontal ? i : 0), 0.93, z + (horizontal ? 0 : i), 0.075, 1.05, 0.075, ink);
    for (const y of [0.46, 0.92, 1.44])
      box(x, y, z, horizontal ? w : 0.09, 0.065, horizontal ? 0.09 : d, ink);
    return { x, z, batch: flush(true) };
  });
  const marking = print(1024, 1024, (c) => {
    c.translate(512, 512);
    c.strokeStyle = red;
    c.lineWidth = 19;
    c.beginPath();
    c.arc(0, 0, 465, 0, Math.PI * 2);
    c.stroke();
    c.lineWidth = 5;
    c.beginPath();
    c.arc(0, 0, 432, 0, Math.PI * 2);
    c.stroke();
    for (let i = 0; i < 32; i++) {
      c.rotate(Math.PI / 16);
      c.fillStyle = red;
      c.fillRect(-4, 465, 8, i % 4 === 3 ? 45 : 16);
    }
    c.scale(2, 2);
    stamp(c, red);
    c.resetTransform();
    for (let i = 0; i < 30000; i++)
      c.clearRect(random() * 1024, random() * 1024, random() * 5, random() * 4);
  });
  const ring = new Mesh(
    new PlaneGeometry(9, 9),
    new MeshLambertMaterial({ map: marking, transparent: true, opacity: 0.89, depthWrite: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.012;
  ring.receiveShadow = true;
  scene.add(ring);

  // Print works and sign on the far side of the alley.
  box(10, -3, -19, 14, 15, 8, cement);
  box(10, 4.5, -19, 14.3, 0.24, 8.3, ink);
  box(10, 4.75, -19, 14.3, 0.3, 8.3, cement);
  for (let i = 0; i < 7; i++) {
    box(4 + i * 2, 2.48, -14.94, 1.89, 2.21, 0.11, ink);
    box(4 + i * 2, 2.86, -14.88, 1.75, 1.24, 0.06, "#615e55");
    box(4 + i * 2, 2.48, -14.81, 0.06, 2.22, 0.08, ink);
  }
  for (const x of [4, 9, 14]) box(x, 6.8, -17, 0.18, 4.4, 0.2, ink);
  box(9, 7.27, -16.85, 11.5, 3.65, 0.32, ink);
  const board = print(1536, 480, (c) => {
    c.fillStyle = red;
    c.fillRect(0, 0, 1536, 480);
    c.strokeStyle = paper;
    c.lineWidth = 10;
    c.strokeRect(25, 25, 1486, 430);
    c.fillStyle = paper;
    c.font = "1000 270px sans-serif";
    c.textAlign = "center";
    c.translate(768, 240);
    c.transform(1, 0, -0.14, 1, 0, 0);
    c.fillText("OVERPRINT", 0, 95, 1350);
    c.globalAlpha = 0.26;
    c.fillStyle = ink;
    for (let i = 0; i < 15000; i++)
      c.fillRect(random() * 1536 - 768, random() * 480 - 240, random() * 5, 2);
  });
  const sign = new Mesh(new PlaneGeometry(11.3, 3.5), new MeshBasicMaterial({ map: board }));
  sign.position.set(9, 7.27, -16.67);
  scene.add(sign);

  for (const side of [-1, 1]) {
    box(side * 19, -4, 1, 8, 17, 23, cement);
    for (const y of [1.6, 4.6]) {
      box(side * 19, y, 1, 8.5, 0.21, 23.4, ink);
      box(side * 19, y - 1.3, 1, 8.05, 1.6, 22, "#514c48");
    }
    for (let i = -10; i < 13; i += 2) box(side * 14.94, 0, i, 0.45, 9, 0.21, cement);
    box(side * 13.5, -3.2, -12.8, 0.18, 18, 0.18, ink);
    box(side * 13.5, 5.3, -12.8, 0.21, 0.11, 2, ink);
  }
  for (const z of [-13.6, -12.2, -12]) {
    const line = new QuadraticBezierCurve3(
      new Vector3(-13.5, 5.3, z),
      new Vector3(0, z === -12 ? 2.9 : 2.2, z),
      new Vector3(13.5, 5.3, z),
    );
    scene.add(
      new Mesh(new TubeGeometry(line, 32, 0.022, 5, false), new MeshBasicMaterial({ color: ink })),
    );
  }
  // Water tank, iron hoops, ladder and roof.
  box(-11, -5, -18, 10, 14, 8, cement);
  for (const i of [-1, 1])
    for (const j of [-1, 1]) box(-12 + i, 3.6, -17 + j, 0.18, 3.2, 0.18, ink);
  function cylinder(top: number, bottom: number, height: number, y: number, color: string) {
    const part = new Mesh(
      new CylinderGeometry(top, bottom, height, 24),
      new MeshLambertMaterial({ color }),
    );
    part.position.set(-12, y, -17);
    part.castShadow = true;
    scene.add(part);
  }
  cylinder(2, 2, 4, 6.8, "#ae7153");
  for (const y of [4.8, 5.4, 7.8, 8.8]) cylinder(2.06, 2.06, 0.13, y, ink);
  cylinder(0.15, 2.25, 1.12, 9.38, ink);
  for (const x of [-12.4, -11.6]) box(x, 5.5, -14.94, 0.06, 7, 0.06, ink);
  for (let i = 0; i < 16; i++) box(-12, 2.3 + 0.42 * i, -14.94, 0.8, 0.05, 0.05, ink);
  flush(true);
  return {
    occlusion(cx: number, cz: number) {
      for (const { x, z, batch } of rails) batch.visible = cx * x + cz * z < x * x + z * z - 1.8;
    },
    dispose() {
      sun.shadow.dispose();
      sky.dispose();
    },
  };
}
