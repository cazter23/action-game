import type { Game } from "../sim/game";

export function createHud(
  flags: URLSearchParams,
  game: Game,
  reset: () => void,
  signal: AbortSignal,
  onResume: () => void,
) {
  const fps = document.querySelector("output");
  const debug = document.querySelector("pre");
  const button = document.querySelector("footer button");
  const menu = document.querySelector("dialog");
  const resume = document.querySelector("#resume");
  const restart = document.querySelector("#restart");
  if (!menu || !resume || !restart) throw new Error("Missing pause menu");
  function play() {
    menu?.close();
    onResume();
  }
  resume.addEventListener("click", play, { signal });
  restart.addEventListener(
    "click",
    () => {
      reset();
      play();
    },
    { signal },
  );
  menu.addEventListener("cancel", (e) => e.preventDefault(), { signal });
  signal.addEventListener("abort", () => menu.close(), { once: true });
  if (!fps || !debug || !button) throw new Error("Missing HUD markup");
  button.addEventListener("click", reset, { signal });
  window.addEventListener(
    "keydown",
    (e) => {
      if (menu.open) {
        if (e.code === "Escape" && !e.defaultPrevented && !e.repeat) {
          e.preventDefault();
          play();
        }
        return;
      }
      if (e.code === "KeyT" && !e.repeat && !e.ctrlKey && !e.metaKey) reset();
    },
    { signal },
  );
  const capture = document.querySelector("#capture");
  const mode = document.querySelector("#mode");
  document.addEventListener(
    "pointerlockchange",
    () => {
      if (capture) capture.textContent = document.pointerLockElement ? "Mouse" : "Click";
      if (mode) mode.textContent = document.pointerLockElement ? "Look" : "Mouse look";
    },
    { signal },
  );
  document.addEventListener(
    "pointerlockerror",
    () => {
      if (capture) capture.textContent = "L";
      if (mode) mode.textContent = "Retry mouse lock";
    },
    { signal },
  );
  const drill = document.querySelector("#drill span");
  const focus = document.querySelector("#focus");
  fps.hidden = !flags.has("fps");
  debug.hidden = !flags.has("debug");
  let start = performance.now(),
    frames = 0;
  const draw = (now: number, paused: boolean) => {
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
    const label = motion.locked ? "Unlock" : "Lock dummy";
    const target = game.state.dummy;
    const hint = target.hits
      ? `${target.hits} HIT${target.hits === 1 ? "" : "S"}  /  ${target.guardDown ? "GUARD BROKEN" : "GUARD UP"}`
      : "Tap to chain · Hold to break";
    if (drill && drill.textContent !== hint) drill.textContent = hint;
    if (focus && focus.textContent !== label) focus.textContent = label;
    if (debug.hidden || !input) return;
    debug.textContent = [
      `DOJO / ${paused ? "PAUSED" : "LIVE"}   #${game.state.tick}`,
      `pos    ${motion.x.toFixed(2)}  ${motion.z.toFixed(2)}`,
      `speed  ${Math.hypot(motion.vx, motion.vz).toFixed(2)} m/s`,
      `move   ${input.current.x.toFixed(2)}  ${input.current.z.toFixed(2)}`,
      `fists  ${player.combat.phase} ${player.combat.frame} / stop ${game.state.hitstop}`,
      `held   ${input.current.held.join(" ") || "—"}`,
      `buffer ${Object.keys(input.expires).join(" ") || "—"}`,
    ].join("\n");
  };
  return { draw, pause: () => menu.showModal() };
}
