export const actions = ["fists", "blade", "gun", "parry", "dodge", "finisher", "focus"] as const;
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
};

export function bufferInput(
  buffer: BufferedInput,
  input: ActionInput,
  tick: number,
  duration: number,
) {
  buffer.current = { x: input.x, z: input.z, held: [...input.held], pressed: [...input.pressed] };
  for (const action of actions) {
    if ((buffer.expires[action] ?? Infinity) <= tick) delete buffer.expires[action];
  }
  for (const action of input.pressed) buffer.expires[action] = tick + duration;
}

export function consume(buffer: BufferedInput, action: Action) {
  if (buffer.expires[action] === undefined) return false;
  delete buffer.expires[action];
  return true;
}
