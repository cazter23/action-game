export const gameConfig = {
  movement: { speed: 6.4, acceleration: 65, braking: 85, turnRate: 25 },
  vertical: {
    gravity: 24,
    juggleGravity: 11,
    maxFallSpeed: 24,
    launchVy: 10.8,
    juggleVy: 4.8,
    juggleTicks: 22,
    slamVy: -18,
    launchDownTicks: 26,
    slamDownTicks: 43,
  },
  fists: { chainTicks: 32, linkFromImpact: 6, guardTicks: 180 },
  lockRange: 10,
  duel: {
    parryGrace: 8,
    blockGrace: 6,
    playerHP: 100,
    gruntHP: 120,
    swingTicks: 39,
    rushTicks: 49,
    perfectTicks: 5,
    invulnerable: 12,
    dodgeDistance: 2.7,
  },
  bufferTicks: 7,
  baseStats: { parryTicks: 8, chamberCapacity: 6, overdriveRate: 1 },
};
export const snapshotRuntimeConfig = () => structuredClone(gameConfig);
export function restoreRuntimeConfig(snapshot: typeof gameConfig) {
  Object.assign(gameConfig, structuredClone(snapshot));
}
