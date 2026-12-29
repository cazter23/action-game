import { type CombatEvent, spawnCombat, stepPlayerCombat } from "./combat";
import { spawnDefense } from "./defense";
import { type Opponent, spawnGrunt, spawnTarget, stepGrunt } from "./enemies/grunt";
import { gameConfig } from "./gameConfig";
import { spawnGun, stepGuns } from "./guns";
import { type ActionInput, type BufferedInput, bufferInput, neutral } from "./input";
import { type Motion, spawnMotion } from "./movement";
import { stepSeparation, stepTargetPhysics } from "./physics";
import { dojo, type RoomDef, type StageDef } from "./stages";
import type { TargetId } from "./targeting";
import {
  type AbilityId,
  getActiveWeapon,
  isMeleeWeapon,
  type Loadout,
  meleeSlots,
  resolvePlayerBuild,
  type Stats,
  starter,
} from "./weapons";

export const HZ = 60;
export type RunSummary = { stageId: string; ticks: number };
export type SimEvent =
  | CombatEvent
  | {
      type: "actionPressed";
      playerId: number;
      action: ActionInput["pressed"][number];
      tick: number;
    }
  | { type: "runEnded"; summary: RunSummary };
type GameOptions = {
  opponent?: Opponent;
  extra?: boolean;
  seed?: number;
  stage?: StageDef;
  loadout?: Loadout;
  skills?: AbilityId[];
  modifiers?: Partial<Stats>;
};
export function createRng(seed: number) {
  let state = seed >>> 0;
  return {
    next() {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    },
    snapshot: () => state,
    restore(value: number) {
      state = value >>> 0;
    },
  };
}

export type PlayerState = ReturnType<typeof resolvePlayerBuild> & {
  id: number;
  input: BufferedInput;
  motion: Motion;
  focus: TargetId;
  defense: ReturnType<typeof spawnDefense>;
  combat: ReturnType<typeof spawnCombat>;
  gun: ReturnType<typeof spawnGun>;
};
export type State = {
  extra: ReturnType<typeof spawnTarget> | null;
  dummy: ReturnType<typeof spawnTarget>;
  grunt: ReturnType<typeof spawnGrunt> | null;
  slow: number;
  hitstop: number;
  tick: number;
  players: PlayerState[];
  rng: ReturnType<typeof createRng>;
};
type System = (
  state: State,
  inputs: readonly ActionInput[],
  emit: (event: SimEvent) => void,
  room: RoomDef,
) => void;

export function frozen(state: State) {
  return state.hitstop > 0 || (state.slow > 0 && state.slow % 3 !== 0);
}

const bufferInputs: System = (state, inputs, emit) => {
  for (const player of state.players) {
    const input = inputs[player.id] ?? neutral;
    // A directional tap during hitstop keeps its world-space heading on release.
    if (
      meleeSlots.some(
        (slot) => input.pressed.includes(slot) && isMeleeWeapon(getActiveWeapon(player, slot)),
      )
    ) {
      player.combat.intent.x = input.x;
      player.combat.intent.z = input.z;
    }
    if (input.pressed.includes("gun")) {
      player.gun.intent.x = input.x;
      player.gun.intent.z = input.z;
    }
    // Unlock even on ticks where hitstop or Slip-Time pauses combat.
    if (!input.held.includes("focus")) player.motion.locked = false;
    bufferInput(player.input, input, state.tick, gameConfig.bufferTicks, frozen(state));
    for (const action of input.pressed)
      emit({ type: "actionPressed", playerId: player.id, action, tick: state.tick });
  }
};

const stepSystems: System[] = [
  (state, _inputs, _emit, room) => stepTargetPhysics(state, room, 1 / HZ),
  (state, _inputs, emit, room) => stepPlayerCombat(state, room, emit, 1 / HZ),
  (state, _inputs, emit) => stepGuns(state, emit),
  (state, _inputs, emit, room) => stepGrunt(state, room, emit),
  (state, _inputs, _emit, room) => stepSeparation(state, room),
];

// A new field must declare both its initial value and its snapshot representation.
const saveSteps = {
  grunt: (s) => structuredClone(s.grunt),
  slow: (s) => s.slow,
  extra: (s) => structuredClone(s.extra),
  dummy: (s) => structuredClone(s.dummy),
  hitstop: (s) => s.hitstop,
  tick: (s) => s.tick,
  players: (s) => structuredClone(s.players),
  rng: (s) => s.rng.snapshot(),
} satisfies Record<keyof State, (s: State) => unknown>;

export function createGame(options: GameOptions = {}, emit: (event: SimEvent) => void = () => {}) {
  const {
    stage = structuredClone(dojo),
    seed = 1,
    loadout = starter,
    skills = [],
    modifiers = {},
  } = structuredClone(options);
  let opponent = options.opponent ?? "dummy";
  let extra = options.extra ?? false;
  const resetSteps = {
    tick: () => 0,
    grunt: () => (opponent === "grunt" ? spawnGrunt(stage.rooms[0]) : null),
    slow: () => 0,
    extra: () => {
      if (!extra) return null;
      const t = spawnTarget(stage.rooms[0]);
      t.x -= 3;
      t.z += 1;
      return t;
    },
    dummy: () => spawnTarget(stage.rooms[0]),
    hitstop: () => 0,
    players: () => {
      const build = resolvePlayerBuild(gameConfig.baseStats, loadout, skills, modifiers);
      return [
        {
          id: 0,
          defense: spawnDefense(),
          combat: spawnCombat(),
          gun: spawnGun(build.stats.chamberCapacity),
          motion: spawnMotion(stage.rooms[0]),
          focus: "primary" as TargetId,
          ...build,
          input: { current: structuredClone(neutral), expires: {}, heldTicks: {} },
        },
      ];
    },
    rng: () => createRng(seed),
  } satisfies { [K in keyof State]: () => State[K] };
  function initialize(): State {
    return {
      extra: resetSteps.extra(),
      dummy: resetSteps.dummy(),
      grunt: resetSteps.grunt(),
      slow: resetSteps.slow(),
      hitstop: resetSteps.hitstop(),
      tick: resetSteps.tick(),
      players: resetSteps.players(),
      rng: resetSteps.rng(),
    };
  }
  let state = initialize();
  return {
    stage,
    get state() {
      return state;
    },
    step(inputsByPlayer: readonly ActionInput[]) {
      state.tick++;
      bufferInputs(state, inputsByPlayer, emit, stage.rooms[0]);
      if (state.hitstop > 0) {
        state.hitstop--;
        return;
      }
      if (state.slow > 0) {
        const skip = frozen(state);
        state.slow--;
        if (skip) return;
      }
      for (const system of stepSystems) system(state, inputsByPlayer, emit, stage.rooms[0]);
    },
    snapshot() {
      return {
        extra: saveSteps.extra(state),
        dummy: saveSteps.dummy(state),
        grunt: saveSteps.grunt(state),
        slow: saveSteps.slow(state),
        hitstop: saveSteps.hitstop(state),
        tick: saveSteps.tick(state),
        players: saveSteps.players(state),
        rng: saveSteps.rng(state),
      };
    },
    reset(next: Opponent = opponent, withExtra = extra) {
      extra = withExtra;
      opponent = next;
      const summary = { stageId: stage.id, ticks: state.tick };
      state = initialize();
      emit({ type: "runEnded", summary });
    },
  };
}
export type Game = ReturnType<typeof createGame>;
