import {
  Color,
  DoubleSide,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
  Scene,
  WebGLRenderer,
} from "three";
import type { EventBus, GameEvents } from "../events";
import { type Game, HZ } from "../sim/game";
import type { ActionInput } from "../sim/input";
import { angleDelta, spawnMotion } from "../sim/movement";
import type { RoomDef } from "../sim/stages";
import { defaultLook, disposeScene } from "./assets";
import { createCameraController } from "./camera";
import { createCharacter } from "./character";
import { createDummy, createImpact } from "./training";

const plugins = new Map([["dojo", () => import("./dojo")]]);
export async function createView(
  canvas: HTMLCanvasElement,
  room: RoomDef,
  game: Game,
  signal: AbortSignal,
  bus: EventBus<GameEvents>,
) {
  const load = plugins.get(room.id);
  if (!load) throw new Error(`Missing room art: ${room.id}`);
  const { buildRoom } = await load();
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  const scene = new Scene();
  const controller = createCameraController(room);
  const { camera } = controller;
  const stage = buildRoom(scene, room, defaultLook);
  // Isolate the two silhouettes for a two-tick vermilion impact print.
  const backdrop = scene.background;
  const red = new Color("#f14316");
  const ink = new MeshBasicMaterial({ color: "#19151c", side: DoubleSide });
  scene.traverse((node) => {
    if (node instanceof Mesh) node.layers.set(1);
  });
  camera.layers.enable(1);
  const hero = createCharacter(scene);
  const dummy = createDummy(scene);
  const impact = createImpact(scene, bus);
  const prevDummy = spawnMotion(room);
  Object.assign(prevDummy, game.state.dummy);
  const marker = new Mesh(
    new RingGeometry(0.49, 0.56, 32),
    new MeshBasicMaterial({ color: "#22ecff" }),
  );
  marker.rotation.x = -Math.PI / 2;

  const focusIcon = new Mesh(new RingGeometry(0.086, 0.15, 4), marker.material);

  marker.layers.set(1);
  focusIcon.layers.set(1);
  scene.add(marker, focusIcon);
  const previous = spawnMotion(room),
    pose = spawnMotion(room);
  let dirty = true,
    lastTime = -1;
  function player() {
    const current = game.state.players[0];
    if (!current) throw new Error("Missing player");
    return current;
  }
  function resize() {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    dirty = true;
  }
  resize();
  window.addEventListener("resize", resize, { signal });
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      controller.zoom(e.deltaY * 0.01);
      dirty = true;
    },
    { passive: false, signal },
  );
  return {
    worldInput(input: ActionInput, dx: number, dy: number) {
      Object.assign(previous, player().motion);
      Object.assign(prevDummy, game.state.dummy);
      const yaw = controller.steer(previous, dx, dy, prevDummy);
      const c = Math.cos(yaw),
        s = Math.sin(yaw);
      return { ...input, x: input.x * c + input.z * s, z: input.z * c - input.x * s };
    },
    reset() {
      controller.reset();
      Object.assign(previous, player().motion);
      Object.assign(prevDummy, game.state.dummy);
      dirty = true;
    },
    draw(alpha: number) {
      const time = Math.max(0, game.state.tick - 1 + alpha) / HZ;
      if (!dirty && time === lastTime) return;
      lastTime = time;
      const current = player().motion;
      const target = game.state.dummy;
      const x = MathUtils.lerp(prevDummy.x, target.x, alpha),
        z = MathUtils.lerp(prevDummy.z, target.z, alpha);
      dummy(target, x, z);
      marker.position.set(x, 0.023, z);
      focusIcon.position.set(x, 2.18, z);
      if (game.state.hitstop) alpha = 1;
      for (const key of ["x", "z", "vx", "vz", "distance"] as const) {
        pose[key] = MathUtils.lerp(previous[key], current[key], alpha);
      }
      const turn = angleDelta(previous.yaw, current.yaw);
      pose.yaw = previous.yaw + turn * alpha;
      pose.locked = current.locked;
      marker.visible = pose.locked;
      focusIcon.visible = pose.locked;
      controller.follow(pose);
      impact.draw(camera, game.state.tick);
      focusIcon.quaternion.copy(camera.quaternion);
      stage.occlusion(camera.position.x, camera.position.z);
      hero.pose(pose, time, turn, player());
      const flash = impact.flash(game.state.tick);
      if (flash) {
        camera.layers.disable(1);
        scene.background = red;
        scene.overrideMaterial = ink;
      }
      renderer.render(scene, camera);
      if (flash) {
        camera.layers.enable(1);
        scene.background = backdrop;
        scene.overrideMaterial = null;
      }
      dirty = false;
    },
    dispose() {
      ink.dispose();
      impact.dispose();
      stage.dispose();
      disposeScene(scene);
      renderer.dispose();
    },
  };
}
