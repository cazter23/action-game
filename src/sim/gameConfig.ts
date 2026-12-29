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
    jumpVy: 9.8,
    airHangGravity: 9,
    airControl: 0.65,
    airDodgeHoverTicks: 10,
    enemyStepVy: 8.2,
    enemyStepRange: 2.1,
    bounceVy: 8.4,
  },
  combat: {
    chainTicks: 32,
    maxStep: 1.6, // metres per tick
    maxZipStep: 1.85,
    linkFromImpact: 6,
    guardTicks: 180,
    killHitstop: 10,
    killSlowTicks: 36,
    killPush: 3.0,
    killLiftVy: 4.8,
  },
  gun: {
    meleeRefill: 2,
    stepRefill: 2,
    passiveDelayTicks: 45,
    passiveIntervalTicks: 28,
    strafeScale: 0.65,
    drawnTicks: 96,
    aimTicks: 30,
  },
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
