import { element } from "./elements";
import "./shell.css";
import { standardPad } from "../input";
import type { Game } from "../sim/game";

type Screen = "home" | "paused" | "controls" | "debug";
type ShellActions = {
  suspend(): void;
  resume(capture: boolean): void;
  reset(switchOpponent?: boolean, toggleExtra?: boolean): void;
  step(count: number): void;
  inspect(): void;
};

export function createShell(game: Game, actions: ShellActions, signal: AbortSignal) {
  const menu = element<HTMLDialogElement>("menu");
  const panels = {
    home: element("home"),
    paused: element("paused"),
    controls: element("controls"),
    debug: element("debug"),
  };
  let screen: Screen | null = null;
  let parent: "home" | "paused" | null = null;
  let opener: HTMLElement | null = null;
  let usingPad = false;

  function show(next: Screen, focus?: HTMLElement | null) {
    if (!screen) actions.suspend();
    if (next === "controls" || next === "debug") {
      parent = screen === "home" || screen === "paused" ? screen : null;
      opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    screen = next;
    for (const [name, panel] of Object.entries(panels)) panel.hidden = name !== next;
    menu.dataset.screen = next;
    menu.setAttribute(
      "aria-labelledby",
      next === "home" ? "title" : next === "paused" ? "pause-title" : `${next}-title`,
    );
    if (next === "paused") {
      element("switch").textContent = game.state.grunt ? "Train on dummy" : "Fight Grunt";
      element("extra").textContent = game.state.extra ? "Remove dummy" : "Add dummy";
    }
    if (next === "debug") actions.inspect();
    if (!menu.open) menu.showModal();
    menu.scrollTop = 0;
    (focus ?? panels[next].querySelector("button"))?.focus({ preventScroll: true });
  }
  function close() {
    screen = null;
    menu.close();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }
  function play(capture = true) {
    actions.resume(capture && !usingPad);
  }
  function back() {
    if (screen === "home") return;
    if ((screen === "controls" || screen === "debug") && parent) show(parent, opener);
    else play(false);
  }
  function drill(grunt: boolean) {
    if (game.state.tick || !!game.state.grunt !== grunt || game.state.extra) {
      actions.reset(!!game.state.grunt !== grunt, !!game.state.extra);
    }
    play();
  }
  function onClick(selector: string, handler: () => void) {
    for (const button of document.querySelectorAll<HTMLButtonElement>(selector))
      button.addEventListener("click", handler, { signal });
  }
  onClick("#train", () => drill(false));
  onClick("#duel-start", () => drill(true));
  onClick("#resume, #run", () => play());
  onClick("#pause", () => show("paused"));
  onClick("#quit", () => {
    actions.reset();
    show("home");
  });
  onClick("#tools, [data-open=debug]", () => show("debug"));
  onClick("[data-open=controls]", () => show("controls"));
  onClick("[data-back]", back);
  onClick("#reset", () => actions.reset());
  onClick("#restart", () => {
    actions.reset();
    play();
  });
  onClick("#switch", () => {
    actions.reset(true);
    play();
  });
  onClick("#extra", () => {
    actions.reset(false, true);
    play();
  });
  onClick("#debug-reset", () => {
    actions.reset();
    actions.inspect();
  });
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-step]")) {
    button.addEventListener(
      "click",
      () => {
        actions.step(Number(button.dataset.step));
        actions.inspect();
      },
      { signal },
    );
  }
  menu.addEventListener("cancel", (event) => event.preventDefault(), { signal });
  menu.addEventListener(
    "mousedown",
    (event) => {
      // Keep the selected command when clicking the cover or the pause backdrop.
      if (
        (screen === "home" || screen === "paused") &&
        !(event.target instanceof HTMLButtonElement)
      ) {
        event.preventDefault();
      }
    },
    { signal },
  );
  menu.addEventListener(
    "pointermove",
    (event) => {
      const button = event.target;
      if (
        button instanceof HTMLButtonElement &&
        button.closest(".choices") &&
        button !== document.activeElement
      ) {
        button.focus({ preventScroll: true });
      }
    },
    { signal },
  );
  signal.addEventListener("abort", close, { once: true });

  function navigate(direction: number) {
    if (!screen) return;
    const options = Array.from(panels[screen].querySelectorAll("button"));
    const index =
      document.activeElement instanceof HTMLButtonElement
        ? options.indexOf(document.activeElement)
        : -1;
    options[(index + direction + options.length) % options.length]?.focus();
  }
  window.addEventListener(
    "keydown",
    (event) => {
      if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey) return;
      const key = event.code;
      if (screen && key.startsWith("Arrow")) {
        event.preventDefault();
        navigate(key === "ArrowUp" || key === "ArrowLeft" ? -1 : 1);
        return;
      }
      if (event.repeat) return;
      if (key === "F2") {
        event.preventDefault();
        if (screen === "debug") back();
        else if (screen !== "controls") show("debug");
        return;
      }
      if (screen) {
        if (key === "Escape") {
          event.preventDefault();
          back();
        }
        return;
      }
      if (key === "KeyV") actions.reset(false, true);
      if (key === "KeyT" || key === "KeyG") actions.reset(key === "KeyG");
    },
    { signal },
  );
  const menuButtons = [9, 1, 0, 12, 13, 14, 15];
  const pauseButtons = [9];
  let lastButton = -1;
  function pollMenu() {
    const pad = standardPad();
    const keys = screen ? menuButtons : pauseButtons;
    const pressed = pad ? (keys.find((key) => pad.buttons[key]?.pressed) ?? -1) : -1;
    if (pressed === lastButton) return;
    lastButton = pressed;
    if (pressed === -1) return;
    if (!screen) show("paused");
    else if (pressed === 1 || pressed === 9) back();
    else if (pressed === 0 && document.activeElement instanceof HTMLButtonElement) {
      usingPad = true;
      document.activeElement.click();
      usingPad = false;
    } else if (pressed >= 12) navigate(pressed === 12 || pressed === 14 ? -1 : 1);
  }
  return {
    pollMenu,
    show,
    close,
    get open() {
      return screen !== null;
    },
  };
}
