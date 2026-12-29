import type { Action, ActionInput } from "./sim/input";
import { angleDelta } from "./sim/movement";

const mouseSensitivity = 0.004;
const bindings: Record<string, Action> = {
  Mouse0: "fists",
  Mouse2: "blade",
  Mouse3: "gun",
  KeyQ: "gun",
  KeyF: "parry",
  ShiftLeft: "dodge",
  KeyE: "focus",
  Mouse1: "focus",
  KeyR: "finisher",
};
const buttons = { fists: 2, blade: 3, gun: 7, parry: 4, dodge: 0, finisher: 1, focus: 11 } as const;
// A circular dead zone preserves shallow diagonals on both sticks.
function stick(x = 0, z = 0) {
  const length = Math.hypot(x, z);
  const scale = length <= 0.16 ? 0 : (Math.min(1, length) - 0.16) / (0.84 * length);
  return { x: x * scale, z: z * scale };
}

export function connectInput(canvas: HTMLCanvasElement, signal: AbortSignal, onPause: () => void) {
  const keys = new Set<string>();
  const pressed = new Set<Action>();
  let previous = new Set<Action>();
  let heading: number | undefined;
  let suspended = false;
  let captured = false;
  let pending = false;
  let fallback = typeof canvas.requestPointerLock !== "function";
  let dx = 0,
    dy = 0;
  function down(code: string) {
    const action = bindings[code];
    if (action && !keys.has(code)) pressed.add(action);
    keys.add(code);
  }
  function clear() {
    keys.clear();
    pressed.clear();
    previous.clear();
    heading = undefined;
    dx = dy = 0;
  }
  function denied() {
    pending = false;
    fallback = true;
  }
  function captureMouse() {
    if (pending || document.pointerLockElement || !canvas.requestPointerLock) return;
    pending = true;
    dx = dy = 0;
    canvas.requestPointerLock()?.catch(denied);
  }
  document.addEventListener("pointerlockerror", denied, { signal });
  function releaseMouse() {
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  }
  signal.addEventListener("abort", releaseMouse, { once: true });
  document.addEventListener(
    "pointerlockchange",
    () => {
      pending = false;
      const lost = captured && document.pointerLockElement !== canvas;
      captured = document.pointerLockElement === canvas;
      if (captured) fallback = false;
      if (suspended) releaseMouse();
      else if (lost) onPause();
      for (const key of keys) if (key.startsWith("Mouse")) keys.delete(key);
    },
    { signal },
  );
  window.addEventListener(
    "keydown",
    (e) => {
      if (suspended || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (e.code === "Escape") {
        e.preventDefault();
        onPause();
        return;
      }
      if (e.code === "KeyL") {
        if (captured) releaseMouse();
        else captureMouse();
        return;
      }
      if (!fallback && ["KeyW", "KeyA", "KeyS", "KeyD"].includes(e.code)) captureMouse();
      if (e.code.startsWith("Arrow")) e.preventDefault();
      down(e.code);
    },
    { signal },
  );
  window.addEventListener("keyup", (e) => keys.delete(e.code), { signal });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault(), { signal });
  canvas.addEventListener(
    "mousemove",
    (e) => {
      if (!suspended && (document.pointerLockElement === canvas || fallback)) {
        dx += e.movementX;
        dy += e.movementY;
      }
    },
    { signal },
  );
  // Pointer events only report the first button down and the last one up.
  canvas.addEventListener(
    "mousedown",
    (e) => {
      if (suspended) return;
      if (e.button === 0 && !document.pointerLockElement && !fallback) {
        captureMouse();
        return;
      }
      if (e.button === 1) e.preventDefault();
      down(`Mouse${e.button}`);
    },
    { signal },
  );
  window.addEventListener("mouseup", (e) => keys.delete(`Mouse${e.button}`), { signal });
  canvas.addEventListener("pointercancel", clear, { signal });
  window.addEventListener("blur", clear, { signal });
  const axis = (positive: string, negative: string) =>
    Number(keys.has(positive)) - Number(keys.has(negative));
  return {
    clear,
    suspend() {
      suspended = true;
      clear();
      releaseMouse();
    },
    resume() {
      suspended = false;
      clear();
      captureMouse();
    },
    sample() {
      const pad = navigator.getGamepads?.().find((p) => p?.mapping === "standard");
      const held = new Set<Action>();
      for (const code of keys) {
        const action = bindings[code];
        if (action) held.add(action);
      }
      if (pad)
        for (const action of Object.keys(buttons) as Action[]) {
          if (pad.buttons[buttons[action]]?.pressed) held.add(action);
        }
      for (const action of held) if (!previous.has(action)) pressed.add(action);
      previous = held;
      const x = axis("KeyD", "KeyA");
      const z = axis("KeyS", "KeyW");
      const move = stick(pad?.axes[0], pad?.axes[1]);
      if (x || z) {
        // Round keyboard corners before camera rotation. Leave starts, releases
        // and reversals to the movement system's acceleration and braking.
        const target = Math.atan2(x, -z);
        const turn = angleDelta(heading ?? target, target);
        heading = target;
        if (Math.abs(turn) < 1.8 && Math.abs(turn) > 0.06) {
          heading -= turn - Math.sign(turn) * Math.min(0.24, Math.abs(turn) * 0.42);
        }
        move.x = Math.sin(heading);
        move.z = -Math.cos(heading);
      } else {
        heading = undefined;
      }
      const input: ActionInput = {
        ...move,
        held: [...held],
        pressed: [...pressed],
      };
      const look = stick(pad?.axes[2], pad?.axes[3]);
      const lookX = dx * mouseSensitivity + (axis("ArrowRight", "ArrowLeft") + look.x) * 0.035;
      const lookY = dy * mouseSensitivity + (axis("ArrowDown", "ArrowUp") + look.z) * 0.025;
      pressed.clear();
      dx = dy = 0;
      return { input, lookX, lookY };
    },
  };
}
