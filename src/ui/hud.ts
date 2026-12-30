import { parryGrade } from "../sim/defense";
import { cueActive } from "../sim/enemies/grunt";
import type { Game } from "../sim/game";
import { gameConfig } from "../sim/gameConfig";

export function createHud(game: Game, signal: AbortSignal) {
  const opponent = document.querySelector("#opponent");
  const bars = document.querySelector<HTMLElement>("#duel");
  const cue = document.querySelector<HTMLElement>("#cue");
  const you = document.querySelector("progress#player-hp") as HTMLProgressElement | null;
  const enemy = document.querySelector("progress#grunt-hp") as HTMLProgressElement | null;
  if (!opponent || !bars || !cue || !you || !enemy) throw new Error("Missing duel markup");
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
  return () => {
    const player = game.state.players[0];
    if (!player) return;
    const { motion } = player;
    const g = game.state.grunt;
    const toggle = g ? "Train on dummy" : "Fight Grunt";
    if (opponent.textContent !== toggle) opponent.textContent = toggle;
    bars.hidden = !g;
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
  };
}
