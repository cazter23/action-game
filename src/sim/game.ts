import { type CombatEvent, spawnCombat, spawnDummy, stepCombat } from "./combat";
import { gameConfig } from "./gameConfig";
import { type ActionInput, type BufferedInput, bufferInput, neutral } from "./input";
import { type Motion, spawnMotion } from "./movement";
import { dojo, type RoomDef, type StageDef } from "./stages";
import { type AbilityId, type Loadout, resolvePlayerBuild, type Stats, starter } from "./weapons";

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
  combat: ReturnType<typeof spawnCombat>;
};
export type State = {
  dummy: ReturnType<typeof spawnDummy>;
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

const stepSystems: System[] = [
  (state, inputs, emit) => {
    for (const player of state.players) {
      const input = inputs[player.id] ?? neutral;
      bufferInput(player.input, input, state.tick, gameConfig.bufferTicks, state.hitstop > 0);
      for (const action of input.pressed)
        emit({ type: "actionPressed", playerId: player.id, action, tick: state.tick });
    }
  },
  (state, _inputs, emit, room) => stepCombat(state, room, emit, 1 / HZ),
];

// A new field must declare both its initial value and its snapshot representation.
const saveSteps = {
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
  const resetSteps = {
    tick: () => 0,
    dummy: () => spawnDummy(stage.rooms[0]),
    hitstop: () => 0,
    players: () => [
      {
        id: 0,
        combat: spawnCombat(),
        motion: spawnMotion(stage.rooms[0]),
        ...resolvePlayerBuild(gameConfig.baseStats, loadout, skills, modifiers),
        input: { current: structuredClone(neutral), expires: {} },
      },
    ],
    rng: () => createRng(seed),
  } satisfies { [K in keyof State]: () => State[K] };
  function initialize(): State {
    return {
      dummy: resetSteps.dummy(),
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
      for (const system of stepSystems) system(state, inputsByPlayer, emit, stage.rooms[0]);
    },
    snapshot() {
      return {
        dummy: saveSteps.dummy(state),
        hitstop: saveSteps.hitstop(state),
        tick: saveSteps.tick(state),
        players: saveSteps.players(state),
        rng: saveSteps.rng(state),
      };
    },
    reset() {
      const summary = { stageId: stage.id, ticks: state.tick };
      state = initialize();
      emit({ type: "runEnded", summary });
    },
  };
}
export type Game = ReturnType<typeof createGame>;
