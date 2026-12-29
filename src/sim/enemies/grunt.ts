import { attackTarget } from "../director";
import type { PlayerState, State } from "../game";
import { gameConfig } from "../gameConfig";
import { consume } from "../input";
import { slide, spawnMotion, verticalHitRange } from "../movement";
import type { RoomDef } from "../stages";
import { getActiveWeapon, type HitReaction, isMeleeWeapon, meleeSlots } from "../weapons";

export type Opponent = "dummy" | "grunt";
export type DefenseEvent = {
  type: "defense";
  result: "parry" | "deflect" | "block" | "perfect" | "hurt";
  tick: number;
  x: number;
  z: number;
};
export type TellEvent = { type: "tell"; rush: boolean; tick: number };
type Emit = (event: DefenseEvent | TellEvent) => void;
export function spawnTarget(room: RoomDef) {
  const [x, z] = room.focus;
  return {
    ...spawnMotion(room),
    x,
    z,
    guardDown: 0,
    recoil: 0,
    recoilDuration: 0,
    twist: 0,
    pushTicks: 0,
    hits: 0,
    juggleTicks: 0,
    juggleCount: 0,
    slammed: false,
    dragged: false,
    bounced: false,
    launched: false,
  };
}
type Phase = "approach" | "windup" | "recover" | "stagger" | "launched" | "down" | "out";
export function spawnGrunt(room: RoomDef) {
  return {
    ...spawnTarget(room),
    hp: gameConfig.duel.gruntHP,
    phase: "approach" as Phase,
    timer: 36,
    duration: 36,
    rush: false,
    aimX: 0,
    aimZ: 1,
    stride: 0,
  };
}
export function spawnDefense() {
  return {
    hp: gameConfig.duel.playerHP,
    action: "ready" as "ready" | "parry" | "dodge" | "hurt" | "down" | "out",
    frame: 0,
    duration: 0,
    dx: 0,
    dz: 0,
    perfect: false,
    result: null as DefenseEvent["result"] | null,
    resultTicks: 0,
  };
}
export function activeTarget(state: State) {
  return state.grunt ?? state.dummy;
}
export function parryGrade(p: PlayerState, remaining: number) {
  const perfect = p.stats.parryTicks;
  const standard = perfect + gameConfig.duel.parryGrace;
  if (remaining <= perfect) return "parry";
  if (remaining <= standard) return "deflect";
  if (remaining <= standard + gameConfig.duel.blockGrace) return "block";
  return "hurt";
}
export function cueActive(state: State) {
  const g = state.grunt,
    p = state.players[0];
  return (
    !!g &&
    !!p &&
    g.phase === "windup" &&
    g.timer <= (g.rush ? gameConfig.duel.perfectTicks : p.stats.parryTicks)
  );
}
export function frozen(state: State) {
  return state.hitstop > 0 || (state.slow > 0 && state.slow % 3 !== 0);
}

function setPhase(g: ReturnType<typeof spawnGrunt>, phase: Phase, timer: number) {
  g.phase = phase;
  g.timer = g.duration = timer;
  g.stride = 0;
}
export function landTarget(state: State, target: ReturnType<typeof spawnTarget>) {
  target.juggleTicks = 0;
  target.juggleCount = 0;
  if (!target.dragged) {
    target.bounced = false;
    target.launched = false;
  }
  const slammed = target.slammed;
  target.slammed = false;
  target.recoilDuration = slammed ? 18 : 10;
  target.recoil = target.recoilDuration;
  if (target === state.grunt && state.grunt.hp > 0 && state.grunt.phase === "launched") {
    setPhase(
      state.grunt,
      "down",
      slammed ? gameConfig.vertical.slamDownTicks : gameConfig.vertical.launchDownTicks,
    );
  }
}
export function strikeGrunt(
  g: ReturnType<typeof spawnGrunt>,
  damage: number,
  reaction: HitReaction,
) {
  g.hp = Math.max(0, g.hp - damage);
  if (!g.hp) {
    setPhase(g, "out", 0);
    return;
  }
  if (reaction === "launch") {
    setPhase(g, "launched", 0);
    return;
  }
  if (reaction === "slam") {
    if (g.y > 0 || g.vy > 0) setPhase(g, "launched", 0);
    else setPhase(g, "down", gameConfig.vertical.slamDownTicks);
    return;
  }
  if (reaction === "knockdown") {
    if (g.phase === "launched" || g.y > 0 || g.vy > 0) setPhase(g, "launched", 0);
    else setPhase(g, "down", 43);
    return;
  }
  if (g.phase === "launched" || g.y > 0 || g.vy > 0) return;
  if (g.phase !== "windup" || !g.rush) setPhase(g, "stagger", 13);
}

function defend(p: PlayerState, action: PlayerState["defense"]["action"], duration: number) {
  const d = p.defense;
  d.action = action;
  d.frame = 0;
  d.duration = duration;
  d.perfect = false;
  p.motion.vx = p.motion.vz = 0;
  p.combat.phase = "idle";
  p.combat.chainLeft = 0;
  p.combat.air = false;
  p.combat.plunge = false;
  p.combat.airHangTicks = 0;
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
  if (d.action !== "ready" && ++d.frame >= d.duration) d.action = "ready";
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
      defend(p, "dodge", 18);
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
      defend(p, "parry", p.stats.parryTicks + cfg.parryGrace + cfg.blockGrace + 7);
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

function resolve(state: State, p: PlayerState, g: ReturnType<typeof spawnGrunt>, emit: Emit) {
  const body = p.motion,
    d = p.defense;
  const dx = body.x - g.x,
    dz = body.z - g.z;
  const rush = g.rush;
  const distance = Math.hypot(dx, dz);
  const connects =
    distance <= (rush ? 1.85 : 1.5) &&
    dx * g.aimX + dz * g.aimZ > distance * 0.5 &&
    Math.abs(body.y - g.y) < verticalHitRange;
  const event = { type: "defense", tick: state.tick, x: body.x, z: body.z } as const;
  function feedback(result: DefenseEvent["result"], reach = 0) {
    d.result = result;
    d.resultTicks = 24;
    emit({ ...event, result, x: body.x - reach * g.aimX, z: body.z - reach * g.aimZ });
  }
  setPhase(g, "recover", rush ? 46 : 33);
  g.rush = !rush;
  if (d.action === "dodge" && d.frame < gameConfig.duel.invulnerable) {
    if (d.perfect) {
      state.slow = 21;
      feedback("perfect");
    }
    return;
  }
  if (!connects) return;
  const grade = !rush && d.action === "parry" ? parryGrade(p, d.frame + 1) : "hurt";
  if (grade === "parry" || grade === "deflect") {
    const perfect = grade === "parry";
    setPhase(g, "stagger", perfect ? 48 : 22);
    g.pushTicks = 8;
    g.vx = -g.aimX * 0.13;
    g.vz = -g.aimZ * 0.13;
    g.twist = 1;
    g.recoil = g.recoilDuration = 18;
    state.hitstop = perfect ? 4 : 2;
    state.slow = perfect ? 9 : 0;
    // Hold the deflection pose through hitstop, then allow an immediate counter.
    d.duration = d.frame + 1;
    feedback(grade, 0.55);
    return;
  }
  d.hp = Math.max(0, d.hp - (rush ? 28 : grade === "block" ? 4 : 16));
  defend(p, !d.hp ? "out" : rush ? "down" : "hurt", rush ? 38 : grade === "block" ? 8 : 17);
  d.dx = g.aimX;
  d.dz = g.aimZ;
  body.yaw = Math.atan2(d.dx, d.dz);
  state.hitstop = rush ? 6 : 4;
  feedback(grade);
}

export function stepGrunt(state: State, room: RoomDef, emit: Emit) {
  const g = state.grunt;
  const p = attackTarget(state);
  if (!g || !p || g.phase === "launched" || g.y > 0) return;
  const dx = p.motion.x - g.x,
    dz = p.motion.z - g.z;
  const gap = Math.hypot(dx, dz) || 0.001;
  const x = dx / gap,
    z = dz / gap;
  if (g.timer > 0) g.timer--;
  if (g.phase === "windup") {
    if (g.timer === (g.rush ? 16 : p.stats.parryTicks + gameConfig.duel.parryGrace))
      emit({ type: "tell", rush: g.rush, tick: state.tick });
    if (g.timer > 10) {
      g.aimX = x;
      g.aimZ = z;
    }
    g.yaw = Math.atan2(g.aimX, g.aimZ);
    if (g.rush && g.timer < 8 && gap > 1.03) {
      const step = Math.min(0.31, gap - 1.03);
      slide(g, room, g.aimX * step, g.aimZ * step);
    }
    if (!g.rush && g.timer < 4 && gap > 1.05) {
      const step = Math.min(0.11, gap - 1.05);
      slide(g, room, g.aimX * step, g.aimZ * step);
    }
    if (g.timer === 0) resolve(state, p, g, emit);
    return;
  }
  g.yaw = Math.atan2(x, z);
  if (g.phase !== "approach") {
    if (!g.timer) setPhase(g, "approach", 24);
    return;
  }
  const range = g.rush ? 2.95 : 1.44;
  const approach = Math.min(0.065, Math.max(0, gap - range));
  const orbit = (g.rush ? 1 : -1) * (g.timer ? 0.029 : 0);
  const beforeX = g.x,
    beforeZ = g.z;
  slide(g, room, x * approach - z * orbit, z * approach + x * orbit);
  g.stride = Math.hypot(g.x - beforeX, g.z - beforeZ);
  g.distance += g.stride;
  if (!g.timer && gap <= range + 0.05) {
    g.aimX = x;
    g.aimZ = z;
    setPhase(g, "windup", g.rush ? gameConfig.duel.rushTicks : gameConfig.duel.swingTicks);
  }
}
