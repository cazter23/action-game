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
import { activeTarget, selectTarget, targetFor } from "../sim/targeting";
import { defaultLook, disposeScene } from "./assets";
import { createCameraController } from "./camera";
import { createCharacter } from "./character";
import { createGrunt } from "./grunt";
import { createImpact } from "./impact";
import { createTrails } from "./trails";
import { createDummy } from "./training";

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
  const dummy = createDummy(scene),
    extraDummy = createDummy(scene);
  const previousExtra = spawnMotion(room);
  if (game.state.extra) Object.assign(previousExtra, game.state.extra);
  let cycle = false,
    lastWheel = -Infinity;
  const grunt = createGrunt(scene, bus);
  const impact = createImpact(scene, bus);
  const trails = createTrails(scene, bus);
  const previousTarget = spawnMotion(room);
  Object.assign(previousTarget, activeTarget(game.state));
  const marker = new Mesh(
    new RingGeometry(0.49, 0.56, 32),
    new MeshBasicMaterial({ color: "#22ecff" }),
  );
  marker.rotation.x = -Math.PI / 2;
  const preview = new Mesh(
    new RingGeometry(0.42, 0.46, 28),
    new MeshBasicMaterial({ color: "#fff4c8", transparent: true, opacity: 0.82 }),
  );
  preview.rotation.x = -Math.PI / 2;
  preview.layers.set(1);
  scene.add(preview);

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
      if (game.state.extra && player().motion.locked) {
        if (e.deltaY && e.timeStamp - lastWheel > 120) cycle = true;
        lastWheel = e.timeStamp;
      } else controller.zoom(e.deltaY * 0.01);
      dirty = true;
    },
    { passive: false, signal },
  );
  return {
    worldInput(input: ActionInput, dx: number, dy: number) {
      Object.assign(previous, player().motion);
      Object.assign(previousTarget, activeTarget(game.state));
      if (game.state.extra) Object.assign(previousExtra, game.state.extra);
      if (cycle) {
        input = { ...input, pressed: [...input.pressed, "cycle"] };
        cycle = false;
      }
      const yaw = controller.steer(previous, dx, dy, targetFor(game.state, player().focus));
      const c = Math.cos(yaw),
        s = Math.sin(yaw);
      return { ...input, lookYaw: yaw, x: input.x * c + input.z * s, z: input.z * c - input.x * s };
    },
    reset() {
      controller.reset();
      lastWheel = -Infinity;
      cycle = false;
      if (game.state.extra) Object.assign(previousExtra, game.state.extra);
      Object.assign(previous, player().motion);
      Object.assign(previousTarget, activeTarget(game.state));
      dirty = true;
    },
    draw(alpha: number) {
      const time = Math.max(0, game.state.tick - 1 + alpha) / HZ;
      if (!dirty && time === lastTime) return;
      lastTime = time;
      const current = player().motion;
      // Snap the combat pose on impact while the camera keeps easing.
      const cameraAlpha = alpha;
      if (game.state.hitstop) alpha = 1;
      const target = activeTarget(game.state);
      const x = MathUtils.lerp(previousTarget.x, target.x, alpha),
        y = MathUtils.lerp(previousTarget.y, target.y, alpha),
        z = MathUtils.lerp(previousTarget.z, target.z, alpha);
      dummy(target, x, y, z, !game.state.grunt);
      const extra = game.state.extra;
      const ex = extra ? MathUtils.lerp(previousExtra.x, extra.x, alpha) : 0;
      const ey = extra ? MathUtils.lerp(previousExtra.y, extra.y, alpha) : 0;
      const ez = extra ? MathUtils.lerp(previousExtra.z, extra.z, alpha) : 0;
      extraDummy(extra ?? target, ex, ey, ez, !!extra);
      const p = player();
      const id = p.motion.locked
        ? p.focus
        : p.combat.phase === "startup"
          ? p.combat.tracking
            ? p.combat.target
            : null
          : selectTarget(game.state, p);
      const tx = id === "extra" ? ex : x,
        ty = id === "extra" ? ey : y,
        tz = id === "extra" ? ez : z;
      preview.visible =
        !p.motion.locked && !!id && !!p.defense.hp && game.state.grunt?.phase !== "out";
      preview.position.set(tx, 0.025, tz);
      marker.position.set(tx, 0.023, tz);
      focusIcon.position.set(tx, 2.18 + ty, tz);
      for (const key of ["x", "y", "z", "vx", "vy", "vz", "distance"] as const) {
        pose[key] = MathUtils.lerp(previous[key], current[key], alpha);
      }
      const turn = angleDelta(previous.yaw, current.yaw);
      pose.yaw = previous.yaw + turn * alpha;
      pose.locked = current.locked;
      marker.visible = pose.locked && game.state.grunt?.phase !== "out";
      focusIcon.visible =
        marker.visible && (id === "extra" || game.state.grunt?.phase !== "windup");
      controller.follow(pose, cameraAlpha);
      impact.draw(camera, game.state.tick);
      trails.draw(pose, game.state.tick);
      grunt.draw(game.state, x, y, z, camera);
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
      grunt.dispose();
      ink.dispose();
      impact.dispose();
      trails.dispose();
      stage.dispose();
      disposeScene(scene);
      renderer.dispose();
    },
  };
}
