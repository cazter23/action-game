import "./ui/style.css";
import { subscribeAudio } from "./audio";
import { EventBus, type GameEvents } from "./events";
import { connectInput } from "./input";
import { trackRuns } from "./meta/profile";
import { createView } from "./render";
import { createGame, HZ } from "./sim/game";
import { gameConfig, restoreRuntimeConfig, snapshotRuntimeConfig } from "./sim/gameConfig";
import { createDebug } from "./ui/debug";
import { createHud } from "./ui/hud";
import { createShell } from "./ui/shell";

declare global {
  interface Window {
    __game?: Awaited<ReturnType<typeof boot>>;
  }
}

async function boot() {
  const flags = new URLSearchParams(location.search);
  const muted = flags.has("mute");
  const controller = new AbortController();
  const { signal } = controller;
  const bus = new EventBus<GameEvents>();
  const game = createGame(
    { extra: flags.has("extra"), opponent: flags.get("opponent") === "grunt" ? "grunt" : "dummy" },
    (event) => bus.emit("sim", event),
  );
  const room = game.stage.rooms.find((r) => r.id === (flags.get("room") ?? "dojo"));
  if (!room) throw new Error("Unknown room. Try ?room=dojo");
  const canvas = document.querySelector("canvas");
  if (!canvas) throw new Error("Missing canvas");
  const view = await createView(canvas, room, game, signal, bus);
  const input = connectInput(canvas, signal, () => shell.show("paused"));
  const stopMeta = trackRuns(bus, { version: 1, unlocks: [] });
  const stopAudio = subscribeAudio(bus, muted, signal);
  function reset(switchOpponent = false, toggleExtra = false) {
    sync();
    game.reset(
      switchOpponent ? (game.state.grunt ? "dummy" : "grunt") : undefined,
      toggleExtra ? !game.state.extra : undefined,
    );
    input.clear();
    view.reset();
    render(previous);
  }
  const debug = createDebug(game, bus, flags, signal);
  const drawHud = createHud(game, signal);
  const shell = createShell(
    game,
    {
      suspend() {
        input.suspend();
        paused = true;
      },
      resume,
      reset,
      step,
      inspect: debug.inspect,
    },
    signal,
  );
  const frameSystems = [() => view.draw(paused ? 1 : debt), drawHud, debug.draw];
  let paused = false,
    previous = performance.now(),
    debt = 0,
    request = 0;
  function tick() {
    const {
      input: actions,
      lookX,
      lookY,
      drill,
    } = input.sample(!!game.state.extra && !!game.state.players[0]?.motion.locked);
    if (drill) {
      reset(drill === 15, drill === 14);
      return;
    }
    game.step([view.worldInput(actions, lookX, lookY)]);
  }
  function render(now: number) {
    for (const system of frameSystems) system(now, paused);
  }
  function frame(now: number) {
    if (!document.hidden) shell.pollMenu();
    if (!paused && !document.hidden) {
      debt += Math.min(0.1, Math.max(0, now - previous) / 1000) * HZ * debug.rate;
      while (debt >= 1) {
        debt--;
        tick();
      }
    }
    previous = now;
    render(now);
    request = requestAnimationFrame(frame);
  }
  function sync() {
    previous = performance.now();
    debt = 0;
  }
  document.addEventListener(
    "visibilitychange",
    () => {
      sync();
      input.clear();
    },
    { signal },
  );
  function resume(capture = false) {
    if (shell.open) {
      shell.close();
      input.resume(capture);
    }
    sync();
    paused = false;
  }
  function step(count = 1) {
    if (!Number.isSafeInteger(count) || count < 0 || count > 36000)
      throw new RangeError("Step 0–36000 ticks");
    paused = true;
    for (let i = 0; i < count; i++) tick();
    render(performance.now());
  }
  function dispose() {
    cancelAnimationFrame(request);
    controller.abort();
    stopMeta();
    stopAudio();
    view.dispose();
    delete window.__game;
  }
  if (!["room", "opponent", "extra", "debug", "fps"].some((key) => flags.has(key)))
    shell.show("home");
  import.meta.hot?.dispose(dispose);
  request = requestAnimationFrame(frame);
  return {
    muted,
    room: room.id,
    config: gameConfig,
    snapshotRuntimeConfig,
    restoreRuntimeConfig,
    snapshot: game.snapshot,
    get tick() {
      return game.state.tick;
    },
    get paused() {
      return paused;
    },
    pause() {
      paused = true;
    },
    resume,
    step,
    reset,
    dispose,
  };
}
boot()
  .then((api) => {
    window.__game = api;
  })
  .catch((error) => {
    console.error(error);
    const message = document.querySelector("p");
    if (message) {
      message.hidden = false;
      message.textContent = `Could not open Dojo. ${error.message}`;
    }
  });
