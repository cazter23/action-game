export const actions = [
  "fists",
  "blade",
  "gun",
  "parry",
  "dodge",
  "finisher",
  "focus",
  "cycle",
  "jump",
] as const;
export type Action = (typeof actions)[number];
export type ActionInput = {
  x: number;
  z: number;
  held: readonly Action[];
  pressed: readonly Action[];
};
export const neutral: ActionInput = { x: 0, z: 0, held: [], pressed: [] };
export type BufferedInput = {
  current: ActionInput;
  expires: Partial<Record<Action, number>>;
  heldTicks: Partial<Record<Action, number>>;
};

export function bufferInput(
  buffer: BufferedInput,
  input: ActionInput,
  tick: number,
  duration: number,
  frozen = false,
) {
  buffer.current = { x: input.x, z: input.z, held: [...input.held], pressed: [...input.pressed] };
  for (const action of actions) {
    if (input.pressed.includes(action)) {
      if (input.held.includes(action)) buffer.heldTicks[action] = 1;
      else delete buffer.heldTicks[action];
    } else if (input.held.includes(action)) {
      buffer.heldTicks[action] = (buffer.heldTicks[action] ?? 0) + 1;
    } else {
      delete buffer.heldTicks[action];
    }
    const expiry = buffer.expires[action];
    if (expiry === undefined) continue;
    // Capture taps during hitstop without spending their playable ticks.
    if (frozen) buffer.expires[action] = expiry + 1;
    else if (expiry <= tick) delete buffer.expires[action];
  }
  // Focus is a hold. Releasing it also discards any queued target switch.
  if (!input.held.includes("focus")) delete buffer.expires.cycle;
  for (const action of input.pressed) {
    if (action !== "focus" && (action !== "cycle" || input.held.includes("focus")))
      buffer.expires[action] = tick + duration;
  }
}

export function consume(buffer: BufferedInput, action: Action) {
  if (buffer.expires[action] === undefined) return false;
  delete buffer.expires[action];
  return true;
}
