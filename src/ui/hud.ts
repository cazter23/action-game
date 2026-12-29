import type { Game } from "../sim/game";

export function createHud(
  flags: URLSearchParams,
  game: Game,
  reset: () => void,
  signal: AbortSignal,
) {
  const fps = document.querySelector("output");
  const debug = document.querySelector("pre");
  const button = document.querySelector("button");
  if (!fps || !debug || !button) throw new Error("Missing HUD markup");
  button.addEventListener("click", reset, { signal });
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.code === "KeyT" && !e.repeat && !e.ctrlKey && !e.metaKey) reset();
    },
    { signal },
  );
  const look = document.querySelector("#look");
  document.addEventListener(
    "pointerlockchange",
    () => {
      if (look) look.textContent = document.pointerLockElement ? "Esc" : "Drag / L";
    },
    { signal },
  );
  const focus = document.querySelector("#focus");
  fps.hidden = !flags.has("fps");
  debug.hidden = !flags.has("debug");
  let start = performance.now(),
    frames = 0;
  return (now: number, paused: boolean) => {
    if (!fps.hidden) {
      frames++;
      if (now - start >= 500) {
        fps.value = `${Math.round((frames * 1000) / (now - start))} FPS`;
        start = now;
        frames = 0;
      }
    }
    const player = game.state.players[0];
    if (!player) return;
    const { input, motion } = player;
    const label = motion.locked ? "Unlock" : "Lock center";
    if (focus && focus.textContent !== label) focus.textContent = label;
    if (debug.hidden || !input) return;
    debug.textContent = [
      `DOJO / ${paused ? "PAUSED" : "LIVE"}   #${game.state.tick}`,
      `pos    ${motion.x.toFixed(2)}  ${motion.z.toFixed(2)}`,
      `speed  ${Math.hypot(motion.vx, motion.vz).toFixed(2)} m/s`,
      `move   ${input.current.x.toFixed(2)}  ${input.current.z.toFixed(2)}`,
      `held   ${input.current.held.join(" ") || "—"}`,
      `buffer ${Object.keys(input.expires).join(" ") || "—"}`,
    ].join("\n");
  };
}
