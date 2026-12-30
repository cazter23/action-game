import { resetCombo, spawnCombo } from "./combo";
import { type DefenseEvent, stepDefense } from "./defense";
import type { TellEvent } from "./enemies/grunt";
import type { PlayerState, State } from "./game";
import { gameConfig } from "./gameConfig";
import { aimingPistols, refillChamber, type ShotEvent } from "./guns";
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
    combo: spawnCombo(),
    heavy: false,
    holdBonus: 0,
    released: false,
    swung: false,
    air: false,
    plunge: false,
    descentStart: 0,
    airHangTicks: 0,
    airChains: 0,
    airHits: 0,
    airWhiffs: 0,
    airDodges: 0,
    stepTicks: 0,
    yaw: 0,
    travel: 0,
    tracking: false,
    zip: "none" as "none" | "pending" | "rushing",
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

function isAirborne(target: Target) {
  return target.y > 0 || target.vy > 0;
}

function resetAirBudget(player: PlayerState) {
  const c = player.combat;
  c.airHangTicks = 0;
  c.airChains = 0;
  c.airHits = 0;
  c.airWhiffs = 0;
  c.airDodges = 0;
  c.stepTicks = 0;
  player.gun.airShots = 0;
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

  const chain = activeChain(weapon, airborne);
  const next = airborne
    ? c.combo.remaining && c.air && c.slot === slot
      ? c.index + 1
      : 0
    : c.combo.groundSteps;
  c.index = next % chain.length;
  c.slot = slot;
  c.air = airborne;
  c.plunge = false;
  c.phase = "startup";
  player.gun.phase = "idle";
  player.gun.activeTicks = 0;
  c.frame = 0;
  c.descentStart = 0;
  c.hit = c.heavy = c.released = c.swung = false;
  const holdLimit = airborne ? (weapon.airHold ?? weapon.hold) : weapon.hold;
  const preHeld = Math.max(0, (player.input.heldTicks[slot] ?? 1) - 1);
  c.holdBonus = Math.min(4, Math.max(0, holdLimit - 3), preHeld);
  const directed = Math.hypot(current.x, current.z) > 0.1;
  const followShot = !directed && c.combo.lastSlot === "gun" && c.combo.target !== null;
  const zipRange =
    !airborne && weapon.groundZip
      ? body.locked || followShot
        ? gameConfig.lockRange
        : directed
          ? gameConfig.combat.softZipRange
          : 0
      : 0;
  const picked = body.locked
    ? player.focus
    : followShot && zipRange
      ? selectTarget(state, player, false, current, zipRange)
      : (selectTarget(state, player, false, current, weapon.range) ??
        (zipRange > weapon.range ? selectTarget(state, player, false, current, zipRange) : null));
  c.target = picked ?? "primary";
  const target = targetFor(state, c.target);
  const x = target.x - body.x,
    z = target.z - body.z;
  const gap = Math.hypot(x, z);
  const intent = directed ? Math.atan2(-current.x, -current.z) : body.yaw;
  const aim = Math.atan2(-x, -z);
  const acquire =
    picked !== null &&
    gap <= (airborne && body.locked && weapon.airZip ? gameConfig.lockRange : weapon.range) &&
    !(target === state.grunt && state.grunt.phase === "down");
  const airLongZip =
    airborne &&
    acquire &&
    !!weapon.airZip &&
    !!weapon.groundZip &&
    isAirborne(target) &&
    Math.max(0, gap - weapon.standOff) >
      (chain[c.index] ?? chain[0]).startup * gameConfig.combat.maxZipStep;
  c.zip = airLongZip
    ? "rushing"
    : picked !== null &&
        (body.locked || directed || picked === c.combo.target) &&
        gap > weapon.range &&
        gap <= zipRange &&
        !isAirborne(target) &&
        !(target === state.grunt && state.grunt.phase === "down")
      ? "pending"
      : "none";
  c.tracking = acquire;
  c.yaw = acquire || c.zip === "pending" ? aim : intent;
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
    if (player.combat.heavy && weapon.airHeavy) {
      return { ...weapon.airHeavy, recovery: weapon.airHeavy.landingRecovery, side: light.side };
    }
    if (player.combat.phase !== "idle" && player.combat.zip === "rushing" && weapon.groundZip) {
      return { ...light, startup: weapon.groundZip.startup };
    }
    return light;
  }
  if (player.combat.phase !== "idle" && player.combat.zip === "rushing" && weapon.groundZip) {
    return { ...light, ...weapon.groundZip };
  }
  return player.combat.heavy ? { ...weapon.heavy, side: light.side } : light;
}

function landPlunge(state: State, player: PlayerState, emit: (event: CombatEvent) => void) {
  const { motion: body, combat: c } = player;
  const weapon = activeMelee(player);
  const airHeavy = weapon.airHeavy;
  c.plunge = false;
  c.hit = false;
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
    resetCombo(player);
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

// Remaining distance on a cubic smoothstep. Taking the ratio between ticks
// lets a moving destination stay live without accumulating an arrival error.
function pursuitFraction(frame: number, duration: number) {
  if (frame >= duration) return 1;
  const previous = (frame - 1) / duration;
  const current = frame / duration;
  return 1 - ((1 - current) / (1 - previous)) ** 2 * ((1 + 2 * current) / (1 + 2 * previous));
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
    c.zip = "none";
    c.frame = 0;
    return;
  }
  const targetDown =
    target === state.grunt && (state.grunt.phase === "down" || state.grunt.phase === "out");
  const targetInAir = isAirborne(target);
  const gap = Math.hypot(target.x - body.x, target.z - body.z);
  if (c.air && c.heavy && c.zip === "rushing") c.zip = "none";
  // A tap commits the rush. Holding still selects the normal heavy.
  if (c.zip === "pending") {
    if (c.heavy || targetDown || targetInAir) c.zip = "none";
    else if (c.released) {
      const directed = Math.hypot(c.intent.x, c.intent.z) > 0.1;
      const focused = body.locked && player.focus === c.target;
      const followShot = !directed && c.combo.lastSlot === "gun" && c.combo.target === c.target;
      const range =
        focused || followShot
          ? gameConfig.lockRange
          : directed
            ? gameConfig.combat.softZipRange
            : 0;
      if (range > 0 && gap <= range) {
        c.zip = "rushing";
        c.frame = 1;
        c.tracking = true;
        c.yaw = Math.atan2(body.x - target.x, body.z - target.z);
      } else {
        c.zip = "none";
      }
    }
  }
  if (c.tracking && targetDown) {
    c.tracking = false;
    c.travel = 0;
    c.zip = "none";
  }
  const remaining = c.tracking ? Math.max(0, gap - weapon.standOff) : c.travel;
  const { maxStep, maxZipStep } = gameConfig.combat;
  // Give the ground opener enough time to close long gaps at zip speed.
  if (c.air && c.tracking && c.released && !c.heavy && !c.swung && !targetInAir) {
    c.air = false;
    c.index = 0;
    c.combo.groundSteps = 0;
    const startup = weapon.chain[0].startup;
    c.frame = Math.min(c.frame, Math.max(1, startup - 3));
    if (weapon.groundZip && remaining > (startup - c.frame) * maxZipStep) {
      c.zip = "rushing";
      c.frame = 1;
    } else {
      c.zip = "none";
    }
    // A held button can become a tap late in the windup. Ease from release.
    c.descentStart = c.frame - 1;
    body.vy = 0;
  }
  if (c.air && c.heavy && weapon.airHeavy) {
    body.vy = Math.max(body.vy, 0);
    c.airHangTicks = Math.max(c.airHangTicks, 4);
  }
  const chain = activeChain(weapon, c.air);
  const move = strike(player);
  const light = c.zip === "rushing" ? move : (chain[c.index] ?? chain[0]);
  const groundedPlunge = c.tracking && c.air && !targetInAir && c.heavy && !!weapon.airHeavy;
  const approachFrame = groundedPlunge ? chargeFrame - holdTicks + 1 : c.frame - c.descentStart;
  const approachTicks = groundedPlunge
    ? move.startup - holdTicks + 1
    : light.startup - c.descentStart;
  const t = Math.min(1, approachFrame / approachTicks);
  const prev = (approachFrame - 1) / approachTicks;
  // Follow lateral footwork until the swing begins. A whiff never acquires
  // a new target and the final three ticks always keep their committed aim.
  if (c.tracking && !c.swung) {
    const aim = Math.atan2(body.x - target.x, body.z - target.z);
    c.yaw += Math.max(-0.12, Math.min(0.12, angleDelta(c.yaw, aim)));
  }
  const pursuit = c.tracking && (c.air || body.y > 0);
  const rushing = pursuit || c.zip === "rushing";
  const frac = rushing
    ? pursuitFraction(approachFrame, approachTicks)
    : prev < 1
      ? 1 - ((1 - t) / (1 - prev)) ** 2
      : 0;
  // Reserve enough travel for long locked zips to reach the same contact frame.
  const travel = rushing
    ? Math.max(remaining * frac, remaining - (approachTicks - approachFrame) * maxZipStep)
    : remaining * frac;
  // Wait for the tap or plunge to commit before moving toward a grounded target.
  const waitingForTap =
    c.zip === "pending" || (c.tracking && c.air && !targetInAir && !c.released && !c.heavy);
  const step = waitingForTap
    ? 0
    : prev < 1
      ? Math.min(travel, rushing ? maxZipStep : maxStep)
      : c.tracking && c.heavy && !c.swung
        ? Math.min(remaining, 0.25)
        : 0;
  if (!c.tracking) c.travel -= step;
  const x = -Math.sin(c.yaw),
    z = -Math.cos(c.yaw);
  body.yaw += angleDelta(body.yaw, c.yaw) / Math.max(1, 4 - c.frame);
  slide(body, room, x * step, z * step);
  // Use the same fraction for height as forward travel, including the speed
  // cap at long range. At stand-off distance or final contact, finish cleanly.
  const follow =
    approachFrame >= approachTicks ? 1 : remaining > 0.000001 ? step / remaining : frac;
  if (c.tracking && c.air && targetInAir) {
    // Recompute against the moving target each tick. Arrive level on contact.
    body.y += (target.y - body.y) * (prev < 1 ? follow : c.released && !c.heavy ? 1 : 0.35);
  } else if (pursuit && (!c.air || (c.released && !c.heavy))) {
    body.y *= 1 - follow;
    body.vy = 0;
    if (body.y === 0 && !c.air) resetAirBudget(player);
  }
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
  if (airLight && body.y === 0) {
    resetAirBudget(player);
  } else if (airLight) {
    if (hits.length) {
      c.airHits++;
      if (finishedAirChain) c.airChains++;
    } else {
      c.airWhiffs++;
      c.airChains++;
    }
  }
  if (hits.length) {
    applyHits(state, player, move, hits, emit, x, z, weapon.feel);
  } else resetCombo(player);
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
    } else if (c.phase === "startup" && c.tracking && !c.air && body.y > 0) {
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
      resetAirBudget(player);
      if (c.phase === "plunge") {
        landPlunge(state, player, emit);
        landedPlunge = true;
      } else if (c.air) {
        c.phase = "idle";
        c.air = false;
        c.plunge = false;
        c.zip = "none";
        c.combo.groundSteps = 0;
      }
    }
    if (c.stepTicks > 0) c.stepTicks--;
    if (state.grunt?.phase === "out") {
      if (!landedPlunge && c.phase === "recovery" && ++c.frame >= strike(player).recovery) {
        c.phase = "idle";
        c.zip = "none";
        if (body.y === 0) c.air = false;
      }
      continue;
    }
    if (player.defense.action === "out") continue;
    updateLock(state, player);
    if (landedPlunge) continue;
    if (
      c.combo.remaining &&
      c.phase !== "startup" &&
      c.phase !== "plunge" &&
      --c.combo.remaining === 0
    )
      resetCombo(player);
    if (!stepDefense(state, player, room)) {
      if (c.phase === "recovery" && ++c.frame >= strike(player).recovery) {
        c.phase = "idle";
        c.zip = "none";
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
        c.combo.groundSteps = 0;
        c.air = false;
        c.plunge = false;
        c.zip = "none";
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
          c.zip = "none";
          c.combo.groundSteps = 0;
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
          (!c.air && c.heavy && body.y > 0.1) ||
          launchedGround);
      const canSwitch =
        c.phase === "recovery" &&
        ((!c.heavy && (c.hit || c.frame >= 4)) ||
          (!c.air && c.heavy && body.y > 0.1) ||
          (launchedGround && c.frame >= 1));
      if (player.gun.phase !== "charge" && (c.phase === "idle" || canLinkSame || canSwitch)) {
        const airborne = body.y > 0.1 || body.vy > 0;
        const maxAirHits = player.abilities.has("extraAirCombo") ? 9 : 6;
        const maxAirWhiffs = player.abilities.has("extraAirCombo") ? 2 : 1;
        let chosen: MeleeSlot | null = null;
        let chosenAir = airborne;

        for (const slot of meleeSlots) {
          if (input.expires[slot] === undefined) continue;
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
                isAirborne(peek) &&
                Math.hypot(peek.x - body.x, peek.z - body.z) <=
                  (body.locked ? gameConfig.lockRange : weapon.range)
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
          break;
        }
        if (chosen && consume(input, chosen)) {
          begin(state, player, chosen, chosenAir, maxAirHits, maxAirWhiffs);
        }
      }
      if (c.phase === "idle") {
        // Keep the same stride between shots, including recovery and cooldown.
        const shooting = body.y === 0 && (aimingPistols(player) || input.expires.gun !== undefined);
        const moveInput = shooting
          ? {
              ...input.current,
              lookYaw: input.current.lookYaw ?? body.yaw,
              x: input.current.x * gameConfig.gun.strafeScale,
              z: input.current.z * gameConfig.gun.strafeScale,
            }
          : input.current;
        move(body, moveInput, room, dt, targetFor(state, player.focus));
      } else if (c.phase === "startup") attack(state, player, room, emit);
      else if (c.phase === "plunge") c.frame++;
    }
  }
}
