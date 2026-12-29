export const gameConfig = {
  movement: { speed: 6.4, acceleration: 65, braking: 85, turnRate: 25 },
  bufferTicks: 7,
  baseStats: { parryTicks: 8, chamberCapacity: 6, overdriveRate: 1 },
};
export const snapshotRuntimeConfig = () => structuredClone(gameConfig);
export function restoreRuntimeConfig(snapshot: typeof gameConfig) {
  Object.assign(gameConfig, structuredClone(snapshot));
}
