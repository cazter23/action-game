import { resetCombo } from "./combo";
import type { PlayerState, State } from "./game";
import { gameConfig } from "./gameConfig";
import { consume } from "./input";
import { slide, verticalHitRange } from "./movement";
import type { RoomDef } from "./stages";
import { activeTarget } from "./targeting";
import { getActiveWeapon, isMeleeWeapon, meleeSlots } from "./weapons";

export type DefenseEvent = {
  type: "defense";
  result: "parry" | "deflect" | "block" | "perfect" | "hurt";
  tick: number;
  x: number;
  z: number;
};

export function spawnDefense() {
  return {
    hp: gameConfig.duel.playerHP,
    action: "ready" as "ready" | "parry" | "dodge" | "hurt" | "down" | "out",
    frame: 0,
    duration: 0,
    dx: 0,
    dz: 0,
    perfect: false,
    defended: false,
    result: null as DefenseEvent["result"] | null,
    resultTicks: 0,
  };
}

export function parryGrade(p: PlayerState, remaining: number) {
  const perfect = p.stats.parryTicks;
  const standard = perfect + gameConfig.duel.parryGrace;
  if (remaining <= perfect) return "parry";
  if (remaining <= standard) return "deflect";
  if (remaining <= standard + gameConfig.duel.blockGrace) return "block";
  return "hurt";
}

export function enterDefense(
  p: PlayerState,
  action: PlayerState["defense"]["action"],
  duration: number,
) {
  const d = p.defense;
  d.action = action;
  d.frame = 0;
  d.duration = duration;
  d.perfect = false;
  d.defended = false;
  p.motion.vx = p.motion.vz = 0;
  p.combat.phase = "idle";
  if (action === "hurt" || action === "down" || action === "out") resetCombo(p);
  p.combat.air = false;
  p.combat.plunge = false;
  p.combat.zip = "none";
  p.combat.airHangTicks = 0;
  p.gun.phase = "idle";
}

export function stepDefense(state: State, p: PlayerState, room: RoomDef) {
  const d = p.defense,
    body = p.motion;
  const cfg = gameConfig.duel;
  if (d.resultTicks > 0) d.resultTicks--;
  if (d.action === "out") return true;
  if (
    d.action === "dodge" &&
    d.perfect &&
    d.frame >= 6 &&
    meleeSlots.some(
      (slot) => isMeleeWeapon(getActiveWeapon(p, slot)) && p.input.expires[slot] !== undefined,
    )
  )
    d.action = "ready";
  if (d.action !== "ready" && ++d.frame >= d.duration) {
    if (!d.defended && (d.action === "parry" || d.action === "dodge")) resetCombo(p);
    d.action = "ready";
  }
  if (
    d.action === "ready" &&
    (p.combat.phase === "idle" ||
      (p.combat.phase === "recovery" &&
        (p.combat.frame >= 3 ||
          (body.y === 0 && !p.combat.heavy && p.input.expires.parry !== undefined))))
  ) {
    const target = activeTarget(state);
    const yaw = Math.atan2(body.x - target.x, body.z - target.z);
    const airborne = body.y > 0;
    const maxAirDodges = p.abilities.has("doubleDodge") ? 2 : 1;
    if (
      (p.combat.phase === "idle" || p.combat.frame >= 3) &&
      (!airborne || p.combat.airDodges < maxAirDodges) &&
      consume(p.input, "dodge")
    ) {
      enterDefense(p, "dodge", 18);
      if (airborne) p.combat.airDodges++;
      const { x, z } = p.input.current;
      const length = Math.hypot(x, z);
      d.dx = length > 0.1 ? x / length : Math.cos(yaw);
      d.dz = length > 0.1 ? z / length : -Math.sin(yaw);
      body.yaw = yaw;
      const g = state.grunt;
      d.perfect =
        !!g &&
        g.phase === "windup" &&
        g.timer <= cfg.perfectTicks &&
        Math.abs(body.y - g.y) < verticalHitRange &&
        Math.hypot(body.x - g.x, body.z - g.z) <= (g.rush ? 3.5 : 1.5);
    } else if (!airborne && consume(p.input, "parry")) {
      enterDefense(p, "parry", p.stats.parryTicks + cfg.parryGrace + cfg.blockGrace + 7);
      body.yaw = yaw;
    }
  }
  if (d.action === "dodge") {
    const speed = (cfg.dodgeDistance * (2 * (d.duration - d.frame) - 1)) / d.duration ** 2;
    slide(body, room, d.dx * speed, d.dz * speed);
  } else if ((d.action === "down" || d.action === "hurt") && d.frame < 10) {
    slide(body, room, d.dx * (10 - d.frame) * 0.019, d.dz * (10 - d.frame) * 0.019);
  }
  return d.action !== "ready";
}
