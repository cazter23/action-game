import { type DefenseEvent, stepDefense } from "./defense";
import type { TellEvent } from "./enemies/grunt";
import type { PlayerState, State } from "./game";
import { gameConfig } from "./gameConfig";
import { refillChamber, type ShotEvent } from "./guns";
import { applyHits, applyTargetReaction, type BounceEvent, collectHits, type Impact } from "./hits";
import { consume } from "./input";
import { angleDelta, move, slide, stepVertical, verticalHitRange } from "./movement";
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
  type HitFeel,
  type HitShape,
  isMeleeWeapon,
  type MeleeMove,
  type MeleeSlot,
  type MeleeWeapon,
  meleeSlots,
  type TrailStyle,
  type WeaponSlot,
} from "./weapons";

export { applyTargetReaction, collectHits, type Impact };

export type CombatEvent =
  | TellEvent
  | DefenseEvent
  | Impact
  | BounceEvent
  | ShotEvent
  | { type: "enemyStep"; playerId: number; tick: number; x: number; y: number; z: number }
  | {
      type: "swing";
      playerId: number;
      heavy: boolean;
      air: boolean;
      tick: number;
      slot: WeaponSlot;
      feel: HitFeel;
      trail?: TrailStyle;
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
  player.gun.phase = "idle";
  player.gun.activeTicks = 0;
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
  applyHits(
    state,
    player,
    move,
    hits,
    emit,
    -Math.sin(c.yaw),
    -Math.cos(c.yaw),
    weapon.feel,
    !!airHeavy.bounce,
  );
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
      feel: weapon.feel,
      ...(move.trail ? { trail: move.trail } : {}),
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
    c.chainLeft = c.heavy || finishedAirChain ? 0 : gameConfig.combat.chainTicks;
    applyHits(state, player, move, hits, emit, x, z, weapon.feel);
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

export function stepPlayerCombat(
  state: State,
  room: RoomDef,
  emit: (event: CombatEvent) => void,
  dt: number,
) {
  const targets = liveTargets(state);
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
      player.gun.airShots = 0;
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
        player.gun.phase = "idle";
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
          player.gun.phase = "idle";
          player.gun.airShots = 0;
          refillChamber(player, gameConfig.gun.stepRefill);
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
        ((c.hit && !c.heavy && c.frame + strike(player).stop >= gameConfig.combat.linkFromImpact) ||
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
      if (c.phase === "idle") {
        const shooting = player.gun.phase !== "idle" && body.y === 0;
        const moveInput = shooting
          ? {
              ...input.current,
              x: input.current.x * gameConfig.gun.strafeScale,
              z: input.current.z * gameConfig.gun.strafeScale,
            }
          : input.current;
        move(body, moveInput, room, dt, targetFor(state, player.focus));
        if (player.gun.phase === "fire") body.yaw = player.gun.aimYaw;
      } else if (c.phase === "startup") attack(state, player, room, emit);
      else if (c.phase === "plunge") c.frame++;
    }
  }
}
