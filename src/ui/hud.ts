import { parryGrade } from "../sim/defense";
import { cueActive } from "../sim/enemies/grunt";
import type { Game } from "../sim/game";
import { gameConfig } from "../sim/gameConfig";

export function createHud(
  flags: URLSearchParams,
  game: Game,
  reset: (switchOpponent?: boolean, toggleExtra?: boolean) => void,
  signal: AbortSignal,
  onResume: (capture?: boolean) => void,
) {
  const fps = document.querySelector("output");
  const debug = document.querySelector("pre");
  const button = document.querySelector("footer button");
  const menu = document.querySelector("dialog");
  const resume = document.querySelector("#resume");
  const opponent = document.querySelector("#opponent");
  const change = document.querySelector("#switch");
  const bars = document.querySelector<HTMLElement>("#duel");
  const cue = document.querySelector<HTMLElement>("#cue");
  const you = document.querySelector("progress#player-hp") as HTMLProgressElement | null;
  const enemy = document.querySelector("progress#grunt-hp") as HTMLProgressElement | null;
  if (!opponent || !change || !bars || !cue || !you || !enemy)
    throw new Error("Missing duel markup");
  change.addEventListener(
    "click",
    () => {
      reset(true);
      play();
    },
    { signal },
  );
  const extra = document.querySelector("#extra");
  if (!extra) throw new Error("Missing drill switch");
  extra.addEventListener(
    "click",
    () => {
      reset(false, true);
      play();
    },
    { signal },
  );
  const restart = document.querySelector("#restart");
  if (!menu || !resume || !restart) throw new Error("Missing pause menu");
  function play(capture = true) {
    menu?.close();
    onResume(capture);
  }
  resume.addEventListener("click", () => play(true), { signal });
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
  button.addEventListener("click", () => reset(), { signal });
  window.addEventListener(
    "keydown",
    (e) => {
      if (menu.open) {
        if (e.code === "Escape" && !e.defaultPrevented && !e.repeat) {
          e.preventDefault();
          play(false);
        }
        return;
      }
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === "KeyV") reset(false, true);
      if (e.code === "KeyT" || e.code === "KeyG") reset(e.code === "KeyG");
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
  const chamberBox = document.querySelector<HTMLElement>("#chamber");
  const pipsEl = document.querySelector<HTMLElement>("#pips");
  let pipCount = 0;
  let lastChamber = -1;
  let lastChamberClass = "";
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
    const g = game.state.grunt;
    const toggle = g ? "Train on dummy" : "Fight Grunt";
    if (opponent.textContent !== toggle) opponent.textContent = change.textContent = toggle;
    bars.hidden = !g;
    const extraLabel = game.state.extra ? "Remove dummy · V" : "Add dummy · V";
    if (extra.textContent !== extraLabel) extra.textContent = extraLabel;
    const label = motion.locked ? "Locked" : "Hold to lock";
    let message = "",
      style = "";
    if (g) {
      const d = player.defense;
      if (you.max !== gameConfig.duel.playerHP) you.max = gameConfig.duel.playerHP;
      if (enemy.max !== gameConfig.duel.gruntHP) enemy.max = gameConfig.duel.gruntHP;
      if (you.value !== d.hp) you.value = d.hp;
      if (enemy.value !== g.hp) enemy.value = g.hp;
      if (!g.hp || !d.hp) {
        message = `${!d.hp ? "DOWN" : "K.O."}  /  T · D-PAD ↓  REMATCH`;
        style = "gold";
      } else if (d.resultTicks && d.result && d.result !== "hurt") {
        message = {
          parry: "PERFECT PARRY!",
          deflect: "DEFLECT!",
          block: "EARLY BLOCK",
          perfect: "SLIP-TIME",
        }[d.result];
        style = d.result === "parry" || d.result === "perfect" ? "gold" : "cyan";
      } else if (d.action === "down" || d.action === "hurt") {
        message = d.action === "down" ? "KNOCKDOWN" : "HIT";
        style = "red";
      } else if (g.phase === "windup") {
        const now = cueActive(game.state);
        style = g.rush ? "red" : now ? "gold" : "cyan";
        message = g.rush
          ? now
            ? "SHIFT / A   DODGE NOW!"
            : "RUSH  /  GET READY"
          : now
            ? "F / LB   PARRY NOW!"
            : parryGrade(player, g.timer) === "deflect"
              ? "F / LB   PARRY"
              : "SWING  /  GET READY";
      }
    }
    if (cue.textContent !== message) cue.textContent = message;
    cue.hidden = !message;
    if (cue.className !== style) cue.className = style;
    const target =
      game.state.extra && player.focus === "extra" ? game.state.extra : game.state.dummy;
    const hint =
      game.state.extra && motion.locked
        ? "Wheel / stick flick · Switch"
        : g
          ? "F / LB Parry · Shift / A Dodge"
          : target.hits
            ? `${target.hits} HIT${target.hits === 1 ? "" : "S"}  /  ${target.guardDown ? "GUARD BROKEN" : "GUARD UP"}`
            : "Hold RMB launch/rise · Tap Q snap-shot / air-suspend · Hold Q Twin Burst";
    if (drill && drill.textContent !== hint) drill.textContent = hint;
    if (focus && focus.textContent !== label) focus.textContent = label;
    if (chamberBox && pipsEl) {
      const cap = player.stats.chamberCapacity;
      if (pipCount !== cap) {
        pipsEl.replaceChildren();
        for (let i = 0; i < cap; i++) pipsEl.appendChild(document.createElement("i"));
        pipCount = cap;
        lastChamber = -1;
      }
      if (lastChamber !== player.gun.chamber) {
        lastChamber = player.gun.chamber;
        for (let i = 0; i < pipsEl.children.length; i++) {
          pipsEl.children[i]?.classList.toggle("full", i < lastChamber);
        }
      }
      const nextClass =
        player.gun.dryTicks > 0 ? "dry" : player.gun.refillTicks > 0 ? "refill" : "";
      if (lastChamberClass !== nextClass) {
        lastChamberClass = nextClass;
        chamberBox.className = nextClass;
      }
    }
    if (debug.hidden || !input) return;
    const airTag =
      player.combat.phase === "plunge" || player.combat.plunge
        ? " PLUNGE"
        : player.combat.stepTicks > 0
          ? " STEP"
          : motion.y > 0 || player.combat.air
            ? ` AIR(${player.combat.airHits})`
            : "";
    debug.textContent = [
      `DOJO / ${paused ? "PAUSED" : "LIVE"}   #${game.state.tick}`,
      `pos    ${motion.x.toFixed(2)}  ${motion.y.toFixed(2)}  ${motion.z.toFixed(2)}`,
      `speed  ${Math.hypot(motion.vx, motion.vz).toFixed(2)} m/s`,
      `move   ${input.current.x.toFixed(2)}  ${input.current.z.toFixed(2)}`,
      `${player.combat.slot.padEnd(6)} ${player.combat.phase} ${player.combat.frame}${airTag} / stop ${game.state.hitstop}`,
      `gun    ${player.gun.phase} ${player.gun.chamber}/${player.stats.chamberCapacity} (cd ${player.gun.cooldown})`,
      `held   ${input.current.held.join(" ") || "—"}`,
      `buffer ${Object.keys(input.expires).join(" ") || "—"}`,
    ].join("\n");
  };
  return {
    draw,
    pause: () => {
      if (!menu.open) menu.showModal();
    },
  };
}
