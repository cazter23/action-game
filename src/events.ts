import type { SimEvent } from "./sim/game";
export type GameEvents = { sim: SimEvent };
export class EventBus<Events> {
  private listeners: { [K in keyof Events]?: Set<(event: Events[K]) => void> } = {};
  on<K extends keyof Events>(key: K, listener: (event: Events[K]) => void) {
    const listeners = this.listeners[key] ?? new Set();
    this.listeners[key] = listeners;
    listeners.add(listener);
    return () => listeners.delete(listener);
  }
  emit<K extends keyof Events>(key: K, event: Events[K]) {
    for (const listener of this.listeners[key] ?? []) listener(event);
  }
}
