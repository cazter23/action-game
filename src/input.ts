import type { Action, ActionInput } from "./sim/input";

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
const deadZone = (n = 0) => (Math.sign(n) * Math.max(0, Math.abs(n) - 0.16)) / 0.84;
export function connectInput(canvas: HTMLCanvasElement, signal: AbortSignal) {
  const keys = new Set<string>();
  const pressed = new Set<Action>();
  let previous = new Set<Action>();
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
    dx = dy = 0;
  }
  // Drag remains available on browsers that decline pointer lock.
  function releaseMouse() {
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  }
  signal.addEventListener("abort", releaseMouse, { once: true });
  document.addEventListener(
    "pointerlockchange",
    () => {
      dx = dy = 0;
      for (const key of keys) if (key.startsWith("Mouse")) keys.delete(key);
    },
    { signal },
  );
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (e.code === "KeyL") {
        if (document.pointerLockElement === canvas) releaseMouse();
        else
          canvas.requestPointerLock?.()?.catch(() => {
            /* Keep drag controls. */
          });
        return;
      }
      if (e.code.startsWith("Arrow")) e.preventDefault();
      down(e.code);
    },
    { signal },
  );
  window.addEventListener("keyup", (e) => keys.delete(e.code), { signal });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault(), { signal });
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      if (e.button !== 1 && !document.pointerLockElement) canvas.setPointerCapture(e.pointerId);
    },
    { signal },
  );
  canvas.addEventListener(
    "mousemove",
    (e) => {
      if (document.pointerLockElement === canvas || keys.has("Mouse0") || keys.has("Mouse2")) {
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
      const x = axis("KeyD", "KeyA") || deadZone(pad?.axes[0]);
      const z = axis("KeyS", "KeyW") || deadZone(pad?.axes[1]);
      const length = Math.max(1, Math.hypot(x, z));
      const input: ActionInput = {
        x: x / length,
        z: z / length,
        held: [...held],
        pressed: [...pressed],
      };
      const lookX = dx * 0.005 + (axis("ArrowRight", "ArrowLeft") + deadZone(pad?.axes[2])) * 0.035;
      const lookY = dy * 0.005 + (axis("ArrowDown", "ArrowUp") + deadZone(pad?.axes[3])) * 0.025;
      pressed.clear();
      dx = dy = 0;
      return { input, lookX, lookY };
    },
  };
}
