import {
  activeTarget,
  type DefenseEvent,
  frozen,
  landTarget,
  stepDefense,
  stepGrunt,
  strikeGrunt,
  type TellEvent,
} from "./enemies/grunt";
import type { PlayerState, State } from "./game";
import { gameConfig } from "./gameConfig";
import { consume } from "./input";
import {
  angleDelta,
  capsuleHeight,
  type Motion,
  move,
  slide,
  stepVertical,
  verticalHitRange,
} from "./movement";
import type { RoomDef } from "./stages";
import {
  liveTargets,
  selectTarget,
  type Target,
  type TargetId,
  targetFor,
  updateLock,
} from "./targeting";
import {
  getActiveWeapon,
  type HitReaction,
  type HitShape,
  isMeleeWeapon,
  type MeleeMove,
  type MeleeSlot,
  type MeleeWeapon,
  meleeSlots,
} from "./weapons";

export type Impact = {
  type: "impact";
  tick: number;
  playerId: number;
  x: number;
  y: number;
  z: number;
  heavy: boolean;
  brokeGuard: boolean;
  bounced?: boolean;
  move: string;
  slot: MeleeSlot;
  reaction: HitReaction;
  force: number;
  side: number;
  dx: number;
  dz: number;
};

export type CombatEvent =
  | TellEvent
  | DefenseEvent
  | Impact
  | { type: "enemyStep"; playerId: number; tick: number; x: number; y: number; z: number }
  | { type: "bounce"; tick: number; x: number; z: number }
  | {
      type: "swing";
      playerId: number;
      heavy: boolean;
      air: boolean;
      tick: number;
      slot: MeleeSlot;
      move: string;
    };

export function spawnCombat() {
  return {
    phase: "idle" as "idle" | "startup" | "plunge" | "recovery",
    slot: "fists" as MeleeSlot,
    frame: 0,
    index: 0,
    chainLeft: 0,
    heavy: false,
    holdBonus: 0,
    released: false,
    swung: false,
    air: false,
    plunge: false,
    airHangTicks: 0,
    airChains: 0,
    airHits: 0,
    airWhiffs: 0,
    airDodges: 0,
    stepTicks: 0,
    yaw: 0,
    travel: 0,
    tracking: false,
    intent: { x: 0, z: 0 },
    target: "primary" as TargetId,
    hit: false,
  };
}

function activeMelee(player: PlayerState, slot: MeleeSlot = player.combat.slot): MeleeWeapon {
  const weapon = getActiveWeapon(player, slot);
  if (!isMeleeWeapon(weapon)) throw new Error(`Weapon in slot "${slot}" is not melee`);
  return weapon;
}

export function collectHits(
  body: Motion,
  yaw: number,
  shape: HitShape,
  targets: readonly Target[],
  primary: Target,
): Target[] {
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  if (shape.kind === "capsule") {
    if (!targets.includes(primary) || Math.abs(primary.y - body.y) >= verticalHitRange) return [];
    const dx = primary.x - body.x;
    const dz = primary.z - body.z;
    const along = Math.max(0, Math.min(Math.max(0, shape.reach - shape.radius), dx * fx + dz * fz));
    return Math.hypot(dx - fx * along, dz - fz * along) <= shape.radius ? [primary] : [];
  }
  const minDot = Math.cos(shape.halfAngle);
  const hits: { target: Target; gap: number }[] = [];
  for (const target of targets) {
    if (Math.abs(target.y - body.y) >= verticalHitRange) continue;
    const dx = target.x - body.x;
    const dz = target.z - body.z;
    const gap = Math.hypot(dx, dz);
    if (gap > shape.reach) continue;
    if (shape.halfAngle >= Math.PI || gap <= 0.65 || (dx * fx + dz * fz) / gap >= minDot)
      hits.push({ target, gap });
  }
  hits.sort((a, b) => a.gap - b.gap || (a.target === primary ? -1 : b.target === primary ? 1 : 0));
  return hits.map((entry) => entry.target);
}

function activeChain(weapon: MeleeWeapon, air: boolean) {
  return air && weapon.airChain ? weapon.airChain : weapon.chain;
}

function begin(
  state: State,
  player: PlayerState,
  slot: MeleeSlot,
  airborne: boolean,
  maxAirHits: number,
  maxAirWhiffs: number,
) {
  const { motion: body, combat: c } = player;
  const current = c.intent;
  const weapon = activeMelee(player, slot);
  const wasSamePosture = c.air === airborne;
  const chain = activeChain(weapon, airborne);
  c.index = c.chainLeft && c.slot === slot && wasSamePosture ? (c.index + 1) % chain.length : 0;
  c.slot = slot;
  c.air = airborne;
  c.plunge = false;
  c.phase = "startup";
  c.frame = 0;
  c.hit = c.heavy = c.released = c.swung = false;
  const holdLimit = airborne ? (weapon.airHold ?? weapon.hold) : weapon.hold;
  const preHeld = Math.max(0, (player.input.heldTicks[slot] ?? 1) - 1);
  c.holdBonus = Math.min(4, Math.max(0, holdLimit - 3), preHeld);
  c.chainLeft = 0;
  const picked = body.locked
    ? player.focus
    : selectTarget(state, player, false, current, weapon.range);
  c.target = picked ?? "primary";
  const target = targetFor(state, c.target);
  const x = target.x - body.x,
    z = target.z - body.z;
  const gap = Math.hypot(x, z);
  const directed = Math.hypot(current.x, current.z) > 0.1;
  const intent = directed ? Math.atan2(-current.x, -current.z) : body.yaw;
  const aim = Math.atan2(-x, -z);
  const acquire = picked !== null && gap <= weapon.range;
  c.tracking = acquire;
  c.yaw = acquire ? aim : intent;
  c.travel = (chain[c.index] ?? chain[0]).stepForward ?? 0.24;
  body.vx = body.vz = 0;
  if (airborne && weapon.airChain && c.airHits < maxAirHits && c.airWhiffs < maxAirWhiffs) {
    const first = chain[c.index] ?? chain[0];
    const hover = first.hoverVy ?? 2.6;
    body.vy = body.vy > hover ? Math.min(body.vy, 5.2) : hover;
    c.airHangTicks = first.playerHangTicks ?? 18;
  }
}

export function strike(player: PlayerState): MeleeMove {
  const weapon = activeMelee(player);
  const chain = activeChain(weapon, player.combat.air);
  // Charge the hand that started the windup, even midway through a chain.
  const light = chain[player.combat.index] ?? chain[0];
  if (player.combat.air) {
    return player.combat.heavy && weapon.airHeavy
      ? { ...weapon.airHeavy, recovery: weapon.airHeavy.landingRecovery, side: light.side }
      : light;
  }
  return player.combat.heavy ? { ...weapon.heavy, side: light.side } : light;
}

export function applyTargetReaction(
  target: Target,
  reaction: HitReaction,
  liftVy?: number,
  hangTicks?: number,
  anchorY?: number,
) {
  const v = gameConfig.vertical;
  if (reaction === "launch") {
    target.vy = liftVy ?? v.launchVy;
    target.juggleTicks = hangTicks ?? v.juggleTicks;
    target.juggleCount = 0;
    target.slammed = false;
    target.launched = true;
  } else if (reaction === "juggle") {
    if (target.y > 0 || target.vy > 0) {
      const scale = Math.max(0.55, 1 - target.juggleCount * 0.12);
      const baseVy = (liftVy ?? v.juggleVy) * scale;
      if (anchorY !== undefined) {
        const bias = Math.max(-1.6, Math.min(2.2, (anchorY - target.y) * 3.0));
        target.vy = Math.max(2.0, baseVy + bias);
      } else {
        target.vy = Math.max(target.vy, baseVy);
      }
      target.juggleTicks = hangTicks ?? v.juggleTicks;
      target.juggleCount++;
      target.slammed = false;
    }
  } else if (reaction === "slam") {
    if (target.y > 0 || target.vy > 0) {
      target.vy = liftVy ?? v.slamVy;
      target.juggleTicks = 0;
      target.slammed = true;
    }
  } else if (reaction === "knockdown" && (target.y > 0 || target.vy > 0)) {
    target.juggleTicks = 0;
    target.slammed = true;
  } else if (reaction === "stagger" && (target.y > 0 || target.vy > 0)) {
    const scale = Math.max(0.5, 1 - target.juggleCount * 0.15);
    target.vy = Math.max(target.vy, v.juggleVy * 0.7 * scale);
    target.juggleTicks = Math.max(target.juggleTicks, Math.round(v.juggleTicks * 0.65));
    target.juggleCount++;
    target.slammed = false;
  }
}

function applyHits(
  state: State,
  player: PlayerState,
  move: MeleeMove,
  hits: readonly Target[],
  emit: (event: CombatEvent) => void,
  fallbackX: number,
  fallbackZ: number,
  bounce = false,
) {
  const { motion: body, combat: c } = player;
  c.hit = true;
  state.hitstop = move.stop;
  const anchorY = body.y > 0.1 ? body.y : undefined;
  for (const hit of hits) {
    const grunt = hit === state.grunt ? state.grunt : null;
    const willBounce = bounce && !hit.bounced && (!grunt || grunt.hp > move.damage);
    if (grunt) strikeGrunt(grunt, move.damage, willBounce ? "launch" : move.reaction);
    if (willBounce) {
      hit.bounced = true;
      hit.launched = true;
      hit.slammed = false;
      hit.vy = gameConfig.vertical.bounceVy;
      hit.juggleTicks = 20;
      hit.juggleCount = 0;
      emit({ type: "bounce", tick: state.tick, x: hit.x, z: hit.z });
    } else {
      applyTargetReaction(hit, move.reaction, move.liftVy, move.airHangTicks, anchorY);
      if (bounce && hit.y === 0) hit.bounced = false;
    }
    hit.hits++;
    const brokeGuard = !grunt && !!move.guardBreak && !hit.guardDown;
    if (!grunt && move.guardBreak) hit.guardDown = gameConfig.fists.guardTicks;
    hit.twist = move.side * ("arc" in move ? 0.95 : 0.22 * move.force);
    hit.recoilDuration = Math.round(14 * move.force);
    hit.recoil = hit.recoilDuration;
    hit.pushTicks = move.pushTicks ?? (c.heavy ? 24 : 8);
    let dx = fallbackX,
      dz = fallbackZ;
    if (move.hitShape.kind === "arc") {
      const tx = hit.x - body.x,
        tz = hit.z - body.z;
      const dist = Math.hypot(tx, tz);
      if (dist >= 0.001) {
        dx = tx / dist;
        dz = tz / dist;
      }
    }
    // Velocities in metres per tick, linearly damped to exactly the move distance.
    const push = move.push * (!c.heavy && hit.guardDown ? 1.5 : 1);
    hit.vx = (dx * 2 * push) / (hit.pushTicks + 1);
    hit.vz = (dz * 2 * push) / (hit.pushTicks + 1);
    emit({
      type: "impact",
      tick: state.tick,
      playerId: player.id,
      x: hit.x - dx * 0.3,
      y: hit.y,
      z: hit.z - dz * 0.3,
      heavy: c.heavy,
      brokeGuard,
      bounced: willBounce,
      move: move.name,
      slot: c.slot,
      reaction: move.reaction,
      force: move.force,
      side: move.side,
      dx,
      dz,
    });
  }
}

function landPlunge(state: State, player: PlayerState, emit: (event: CombatEvent) => void) {
  const { motion: body, combat: c } = player;
  const weapon = activeMelee(player);
  const airHeavy = weapon.airHeavy;
  c.plunge = false;
  c.hit = false;
  c.chainLeft = 0;
  if (!airHeavy) {
    c.phase = "idle";
    c.air = false;
    return;
  }
  c.phase = "recovery";
  c.frame = 0;
  c.heavy = true;
  c.air = true;
  const move = strike(player);
  const shockwave: HitShape = { kind: "arc", reach: airHeavy.shockwaveRadius, halfAngle: Math.PI };
  const targets = liveTargets(state);
  const hits = collectHits(body, c.yaw, shockwave, targets, targetFor(state, c.target)).filter(
    (hit) =>
      !(
        hit === state.grunt &&
        (state.grunt.phase === "out" || (state.grunt.phase === "down" && !state.grunt.dragged))
      ),
  );
  for (const t of targets) t.dragged = false;
  if (!hits.length) {
    for (const t of targets) {
      if (t.y === 0) {
        t.bounced = false;
        t.launched = false;
      }
    }
    return;
  }
  applyHits(state, player, move, hits, emit, -Math.sin(c.yaw), -Math.cos(c.yaw), !!airHeavy.bounce);
  for (const t of targets) {
    if (t.y === 0 && t.vy <= 0) {
      t.bounced = false;
      t.launched = false;
    }
  }
}

function attack(
  state: State,
  player: PlayerState,
  room: RoomDef,
  emit: (event: CombatEvent) => void,
) {
  const {
    motion: body,
    combat: c,
    input: { current },
  } = player;
  const weapon = activeMelee(player);
  const target = targetFor(state, c.target);
  const maxAirHits = player.abilities.has("extraAirCombo") ? 9 : 6;
  const maxAirWhiffs = player.abilities.has("extraAirCombo") ? 2 : 1;
  const holdTicks = c.air ? (weapon.airHold ?? weapon.hold) : weapon.hold;
  const canCharge = !c.air || !!weapon.airHeavy;
  c.frame++;
  const chargeFrame = c.frame + c.holdBonus;
  if (!current.held.includes(c.slot)) c.released = true;
  if (!c.released && canCharge && chargeFrame >= holdTicks) c.heavy = true;
  if (
    c.air &&
    !c.heavy &&
    c.released &&
    (!weapon.airChain || c.airHits >= maxAirHits || c.airWhiffs >= maxAirWhiffs)
  ) {
    c.phase = "idle";
    c.air = false;
    c.frame = 0;
    return;
  }
  if (c.air && c.heavy && weapon.airHeavy) {
    body.vy = Math.max(body.vy, 0);
    c.airHangTicks = Math.max(c.airHangTicks, 4);
  }
  const chain = activeChain(weapon, c.air);
  const light = chain[c.index] ?? chain[0];
  const t = Math.min(1, c.frame / light.startup);
  const prev = (c.frame - 1) / light.startup;
  // Follow lateral footwork until the swing begins. A whiff never acquires
  // a new target and the final three ticks always keep their committed aim.
  if (c.tracking && !c.swung) {
    const aim = Math.atan2(body.x - target.x, body.z - target.z);
    c.yaw += Math.max(-0.12, Math.min(0.12, angleDelta(c.yaw, aim)));
  }
  const gap = Math.hypot(target.x - body.x, target.z - body.z);
  const remaining = c.tracking ? Math.max(0, gap - weapon.standOff) : c.travel;
  const frac = prev < 1 ? 1 - ((1 - t) / (1 - prev)) ** 2 : 0;
  const step =
    prev < 1
      ? Math.min(remaining * frac, 1.6)
      : c.tracking && c.heavy && !c.swung
        ? Math.min(remaining, 0.25)
        : 0;
  if (!c.tracking) c.travel -= step;
  const x = -Math.sin(c.yaw),
    z = -Math.cos(c.yaw);
  body.yaw += angleDelta(body.yaw, c.yaw) / Math.max(1, 4 - c.frame);
  slide(body, room, x * step, z * step);
  if (c.air && c.tracking && !c.plunge && (target.y > 0.15 || target.vy > 0)) {
    const dy = (target.y - body.y) * (prev < 1 ? frac : 0.35);
    body.y = Math.max(0.12, body.y + Math.max(-0.55, Math.min(0.75, dy)));
  }
  const move = strike(player);
  const activeFrame = c.heavy ? chargeFrame : c.frame;
  if (!c.swung && (c.released || c.heavy || !canCharge) && activeFrame >= move.startup - 3) {
    c.swung = true;
    emit({
      type: "swing",
      playerId: player.id,
      tick: state.tick,
      heavy: c.heavy,
      air: c.air,
      slot: c.slot,
      move: move.name,
    });
  }
  if (activeFrame < move.startup || (canCharge && !c.heavy && !c.released)) return;
  if (c.air && c.heavy && weapon.airHeavy) {
    c.phase = "plunge";
    c.plunge = true;
    c.frame = 0;
    body.vy = -weapon.airHeavy.plungeSpeed;
    c.airHangTicks = 0;
    return;
  }
  const airLight = c.air && !c.heavy && !!weapon.airChain;
  const finishedAirChain = airLight && c.index === weapon.airChain.length - 1;
  c.phase = "recovery";
  c.frame = 0;
  // One active frame. Collect all valid targets in the move's hit shape.
  const hits = collectHits(body, c.yaw, move.hitShape, liveTargets(state), target).filter(
    (hit) =>
      !(hit === state.grunt && (state.grunt.phase === "down" || state.grunt.phase === "out")),
  );
  if (airLight) {
    if (hits.length) {
      c.airHits++;
      if (finishedAirChain) c.airChains++;
    } else {
      c.airWhiffs++;
      c.airChains++;
    }
  }
  if (hits.length) {
    c.chainLeft = c.heavy || finishedAirChain ? 0 : gameConfig.fists.chainTicks;
    applyHits(state, player, move, hits, emit, x, z);
  }
  if (
    !c.air &&
    c.heavy &&
    move.reaction === "launch" &&
    weapon.pursueVy &&
    !c.released &&
    current.held.includes(c.slot)
  ) {
    body.vy = weapon.pursueVy;
    c.airHangTicks = 14;
    c.chainLeft = 0;
  }
}

export function stepCombat(
  state: State,
  room: RoomDef,
  emit: (event: CombatEvent) => void,
  dt: number,
) {
  if (state.hitstop > 0) {
    state.hitstop--;
    return;
  }
  if (state.slow > 0) {
    const skip = frozen(state);
    state.slow--;
    if (skip) return;
  }
  const targets = liveTargets(state);
  for (const player of state.players) {
    if (player.combat.phase !== "plunge") continue;
    const airHeavy = activeMelee(player).airHeavy;
    if (!airHeavy) continue;
    const body = player.motion;
    for (const target of targets) {
      if (
        target.y > 0 &&
        Math.abs(target.y - body.y) < verticalHitRange &&
        Math.hypot(target.x - body.x, target.z - body.z) <= 1.6
      ) {
        target.vy = Math.min(target.vy, -airHeavy.plungeSpeed);
        target.juggleTicks = 0;
        target.slammed = true;
        target.dragged = true;
      }
    }
  }
  if (!state.players.some((p) => p.combat.phase === "plunge")) {
    for (const target of targets) target.dragged = false;
  }
  for (const target of targets) {
    const wasAirborne = target.y > 0 || target.vy > 0;
    const gravity =
      target.juggleTicks > 0 ? gameConfig.vertical.juggleGravity : gameConfig.vertical.gravity;
    if (target.juggleTicks > 0) target.juggleTicks--;
    const grounded = stepVertical(target, dt, gravity);
    if (wasAirborne && grounded) landTarget(state, target);
    if (target.guardDown) target.guardDown--;
    if (target.recoil) target.recoil--;
    if (target.pushTicks) {
      slide(target, room, target.vx, target.vz);
      const damping = 1 - 1 / target.pushTicks--;
      target.vx *= damping;
      target.vz *= damping;
    }
  }
  for (const player of state.players) {
    const { combat: c, motion: body, input } = player;
    const wasAirborne = body.y > 0 || body.vy > 0 || c.phase === "plunge";
    let gravity = gameConfig.vertical.gravity;
    if (c.phase === "plunge") {
      const airHeavy = activeMelee(player).airHeavy;
      if (airHeavy) body.vy = -airHeavy.plungeSpeed;
      gravity = 0;
    } else if (
      player.defense.action === "dodge" &&
      body.y > 0 &&
      player.defense.frame < gameConfig.vertical.airDodgeHoverTicks
    ) {
      body.vy = 0;
      gravity = 0;
    } else if (c.airHangTicks > 0) {
      c.airHangTicks--;
      gravity = gameConfig.vertical.airHangGravity;
    }
    const grounded = stepVertical(body, dt, gravity);
    let landedPlunge = false;
    if (wasAirborne && grounded) {
      c.airHangTicks = 0;
      c.airChains = 0;
      c.airHits = 0;
      c.airWhiffs = 0;
      c.airDodges = 0;
      c.stepTicks = 0;
      if (c.phase === "plunge") {
        landPlunge(state, player, emit);
        landedPlunge = true;
      } else if (c.air) {
        c.phase = "idle";
        c.air = false;
        c.plunge = false;
        c.chainLeft = 0;
      }
    }
    if (c.stepTicks > 0) c.stepTicks--;
    if (state.grunt?.phase === "out") {
      if (!landedPlunge && c.phase === "recovery" && ++c.frame >= strike(player).recovery) {
        c.phase = "idle";
        if (body.y === 0) c.air = false;
      }
      continue;
    }
    if (player.defense.action === "out") continue;
    updateLock(state, player);
    if (landedPlunge) continue;
    if (!stepDefense(state, player, room)) {
      if (c.chainLeft) c.chainLeft--;
      if (c.phase === "recovery" && ++c.frame >= strike(player).recovery) {
        c.phase = "idle";
        if (body.y === 0) c.air = false;
      }
      if (
        body.y === 0 &&
        body.vy === 0 &&
        (c.phase === "idle" ||
          (c.phase === "recovery" &&
            (c.frame >= 3 || (c.hit && strike(player).reaction === "launch")))) &&
        consume(input, "jump")
      ) {
        body.vy = gameConfig.vertical.jumpVy;
        c.phase = "idle";
        c.chainLeft = 0;
        c.air = false;
        c.plunge = false;
      } else if (
        body.y >= 0.45 &&
        c.stepTicks === 0 &&
        (c.phase === "idle" || c.phase === "recovery" || (c.phase === "startup" && !c.swung)) &&
        input.expires.jump !== undefined
      ) {
        let stepTarget: Target | null = null;
        let bestGap = gameConfig.vertical.enemyStepRange;
        for (const t of targets) {
          if (t === state.grunt && state.grunt.phase === "down") continue;
          if (Math.abs(t.y - body.y) >= verticalHitRange) continue;
          const gap = Math.hypot(t.x - body.x, t.z - body.z);
          if (gap <= bestGap) {
            bestGap = gap;
            stepTarget = t;
          }
        }
        if (stepTarget && consume(input, "jump")) {
          body.vy = gameConfig.vertical.enemyStepVy;
          c.airHangTicks = 8;
          c.phase = "idle";
          c.air = false;
          c.plunge = false;
          c.chainLeft = 0;
          c.airHits = 0;
          c.airWhiffs = 0;
          c.airChains = 0;
          c.airDodges = 0;
          c.stepTicks = 12;
          if (stepTarget.y > 0) {
            stepTarget.juggleTicks = Math.max(stepTarget.juggleTicks, 18);
            stepTarget.vy = Math.max(stepTarget.vy, 1.8);
          }
          emit({
            type: "enemyStep",
            playerId: player.id,
            tick: state.tick,
            x: stepTarget.x,
            y: stepTarget.y + 1,
            z: stepTarget.z,
          });
        }
      }
      const launchedGround = !c.air && c.hit && strike(player).reaction === "launch";
      const canLinkSame =
        c.phase === "recovery" &&
        ((c.hit && !c.heavy && c.frame + strike(player).stop >= gameConfig.fists.linkFromImpact) ||
          (!c.air && c.heavy && body.y > 0.1));
      const canSwitch =
        c.phase === "recovery" &&
        ((!c.heavy && (c.hit || c.frame >= 4)) ||
          (!c.air && c.heavy && body.y > 0.1) ||
          (launchedGround && c.frame >= 1));
      if (c.phase === "idle" || canLinkSame || canSwitch) {
        const airborne = body.y > 0.1 || body.vy > 0;
        const maxAirHits = player.abilities.has("extraAirCombo") ? 9 : 6;
        const maxAirWhiffs = player.abilities.has("extraAirCombo") ? 2 : 1;
        let chosen: MeleeSlot | null = null;
        let chosenAir = airborne;
        let newest = -1;
        for (const slot of meleeSlots) {
          const expiry = input.expires[slot];
          if (expiry === undefined || expiry <= newest) continue;
          if (c.phase === "recovery" && !(slot === c.slot ? canLinkSame : canSwitch)) continue;
          const raw = getActiveWeapon(player, slot);
          if (!isMeleeWeapon(raw)) continue;
          const weapon: MeleeWeapon = raw;
          let slotAir = airborne;
          if (!airborne && weapon.airZip && weapon.airChain) {
            const peekId = body.locked
              ? player.focus
              : selectTarget(state, player, false, c.intent, weapon.range);
            if (peekId !== null) {
              const peek = targetFor(state, peekId);
              if (
                peek.launched &&
                (peek.y >= gameConfig.vertical.airZipMinY || peek.vy >= 4) &&
                Math.hypot(peek.x - body.x, peek.z - body.z) <= weapon.range
              ) {
                slotAir = true;
              }
            }
          }
          if (slotAir) {
            const canLight =
              !!weapon.airChain && c.airHits < maxAirHits && c.airWhiffs < maxAirWhiffs;
            const canHeavy = !!weapon.airHeavy && input.current.held.includes(slot);
            if (!canLight && !canHeavy) continue;
          }
          chosen = slot;
          chosenAir = slotAir;
          newest = expiry;
        }
        if (chosen && consume(input, chosen)) {
          for (const other of meleeSlots) delete input.expires[other];
          begin(state, player, chosen, chosenAir, maxAirHits, maxAirWhiffs);
        }
      }
      if (c.phase === "idle") move(body, input.current, room, dt, targetFor(state, player.focus));
      else if (c.phase === "startup") attack(state, player, room, emit);
      else if (c.phase === "plunge") c.frame++;
    }
  }
  stepGrunt(state, room, emit);
  // Keep the optional training bag from occupying the opponent's space.
  if (state.extra) {
    const primary = activeTarget(state);
    if (Math.abs(state.extra.y - primary.y) < capsuleHeight) {
      const x = state.extra.x - primary.x,
        z = state.extra.z - primary.z;
      const gap = Math.hypot(x, z);
      if (gap < 0.88) {
        const nx = gap ? x / gap : 1,
          nz = gap ? z / gap : 0;
        slide(state.extra, room, nx * (0.88 - gap), nz * (0.88 - gap));
        const left = 0.88 - Math.hypot(state.extra.x - primary.x, state.extra.z - primary.z);
        if (left > 0) slide(primary, room, -nx * left, -nz * left);
      }
    }
  }
  for (const player of state.players) {
    const body = player.motion;
    if (!player.defense.hp || state.grunt?.hp === 0) body.locked = false;
    for (const target of targets) {
      const x = body.x - target.x,
        z = body.z - target.z;
      const gap = Math.hypot(x, z);
      if (gap < 0.78 && gap > 0 && Math.abs(body.y - target.y) < capsuleHeight)
        slide(body, room, x * (0.78 / gap - 1), z * (0.78 / gap - 1));
      if (target !== state.grunt) target.yaw = Math.atan2(x, z);
    }
  }
}
