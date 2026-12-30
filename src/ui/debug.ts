import type { EventBus, GameEvents } from "../events";
import { strike } from "../sim/combat";
import type { Game } from "../sim/game";
import { targetFor } from "../sim/targeting";
import { element } from "./elements";

function readout({ state }: Game, paused: boolean) {
  const player = state.players[0];
  if (!player) return "";
  const { input, motion, combat, gun } = player;
  const target = targetFor(
    state,
    motion.locked ? player.focus : (combat.combo.target ?? "primary"),
  );
  const gap = Math.hypot(target.x - motion.x, target.z - motion.z);
  const buffer = Object.entries(input.expires).map(
    ([action, end]) => `${action} ${end - state.tick}`,
  );
  const move = combat.phase === "idle" ? combat.slot : strike(player).name;
  const air = combat.stepTicks ? "step" : motion.y > 0 ? "air" : "ground";
  return [
    `${paused ? "PAUSED" : "LIVE"}   #${state.tick}   stop ${state.hitstop}   slow ${state.slow}`,
    `pos    ${motion.x.toFixed(2)}  ${motion.y.toFixed(2)}  ${motion.z.toFixed(2)}`,
    `speed  ${Math.hypot(motion.vx, motion.vz).toFixed(2)} m/s   ${air}`,
    `move   ${input.current.x.toFixed(2)}  ${input.current.z.toFixed(2)}`,
    `rival  ${target === state.grunt ? state.grunt.phase : "dummy"}   ${gap.toFixed(2)} m${motion.locked ? " LOCK" : ""}`,
    `melee  ${move}  ${combat.phase} ${combat.frame}`,
    `gun    ${gun.phase} ${gun.chamber}/${player.stats.chamberCapacity}   cd ${gun.cooldown}`,
    `combo  ${combat.combo.hits} hits   ${combat.combo.remaining} ticks left`,
    `held   ${input.current.held.join(" ") || "—"}`,
    `buffer ${buffer.join("  ") || "—"}`,
  ].join("\n");
}

export function createDebug(
  game: Game,
  bus: EventBus<GameEvents>,
  flags: URLSearchParams,
  signal: AbortSignal,
) {
  const stats = element("stats");
  const fps = element<HTMLOutputElement>("fps");
  const speed = element<HTMLOutputElement>("speed");
  const hud = element("hud");
  const inspect = element("inspect");
  const history = element("history");
  const log: string[] = [];
  const off = bus.on("sim", (event) => {
    if (event.type === "runEnded") log.length = 0;
    if (event.type !== "impact" && event.type !== "actionPressed") return;
    const label = event.type === "impact" ? `HIT    ${event.move}` : `INPUT  ${event.action}`;
    log.push(`${String(event.tick).padStart(5)}  ${label}`);
    if (log.length > 6) log.shift();
  });
  signal.addEventListener("abort", off, { once: true });

  let start = performance.now(),
    frames = 0,
    rate = 1;
  function display(id: string, output: HTMLElement, enabled: boolean) {
    const button = element<HTMLButtonElement>(`toggle-${id}`);
    function set(on: boolean) {
      output.hidden = !on;
      button.setAttribute("aria-pressed", String(on));
      if (output === fps) {
        start = performance.now();
        frames = 0;
        fps.value = "— FPS";
      }
    }
    set(enabled);
    button.addEventListener("click", () => set(output.hidden), { signal });
  }
  display("stats", stats, flags.has("debug"));
  display("fps", fps, flags.has("fps"));
  display("hud", hud, true);
  const rates = document.querySelectorAll<HTMLButtonElement>("[data-rate]");
  function setRate(value: number) {
    rate = value;
    for (const button of rates)
      button.setAttribute("aria-pressed", String(Number(button.dataset.rate) === rate));
    speed.hidden = rate === 1;
    speed.value = `${rate}×`;
  }
  for (const button of rates)
    button.addEventListener("click", () => setRate(Number(button.dataset.rate)), { signal });
  setRate(1);

  return {
    get rate() {
      return rate;
    },
    inspect() {
      inspect.textContent = readout(game, true);
      history.textContent = log.join("\n") || "No inputs this drill";
    },
    draw(now: number, paused: boolean) {
      if (!fps.hidden) {
        frames++;
        if (now - start >= 500) {
          fps.value = `${Math.round((frames * 1000) / (now - start))} FPS`;
          start = now;
          frames = 0;
        }
      }
      if (!stats.hidden) {
        const text = readout(game, paused);
        if (stats.textContent !== text) stats.textContent = text;
      }
    },
  };
}
