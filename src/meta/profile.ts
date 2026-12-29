import type { EventBus, GameEvents } from "../events";
import type { RunSummary } from "../sim/game";
import type { WeaponId } from "../sim/weapons";

export type ProfileSave = { version: 1; unlocks: WeaponId[]; lastRun?: RunSummary };
export function trackRuns(bus: EventBus<GameEvents>, profile: ProfileSave) {
  return bus.on("sim", (event) => {
    if (event.type === "runEnded") profile.lastRun = event.summary;
  });
}
