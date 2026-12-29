import type { EventBus, GameEvents } from "../events";
import type { SimEvent } from "../sim/game";

// No AudioContext is needed until the first Dojo sounds land.
export function subscribeAudio(
  bus: EventBus<GameEvents>,
  muted: boolean,
  play: (event: SimEvent) => void,
) {
  return bus.on("sim", (event) => {
    if (!muted) play(event);
  });
}
