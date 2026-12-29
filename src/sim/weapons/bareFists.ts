export const bareFists = {
  slot: "fists",
  name: "Bare Fists",
  range: 6,
  standOff: 1.02,
  reach: 1.32,
  hold: 14,
  chain: [
    { name: "Jab", side: -1, startup: 6, recovery: 9, stop: 4, force: 0.72, push: 0.12 },
    { name: "Cross", side: 1, startup: 6, recovery: 10, stop: 5, force: 1, push: 0.2 },
    {
      name: "Hook",
      arc: true,
      side: -1,
      startup: 8,
      recovery: 13,
      stop: 6,
      force: 1.25,
      push: 1.1,
    },
  ],
  heavy: { name: "Breaker", startup: 18, recovery: 18, stop: 8, force: 1.65, push: 4.2 },
} as const;
