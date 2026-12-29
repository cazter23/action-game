import { bareFists } from "./bareFists";

export const WEAPONS = {
  bareFists,
  katana: { slot: "blade", name: "Katana" },
  dualPistols: { slot: "gun", name: "Dual Pistols" },
} as const;

export type WeaponId = keyof typeof WEAPONS;
type Slot = (typeof WEAPONS)[WeaponId]["slot"];
type InSlot<S extends Slot> = {
  [Id in WeaponId]: (typeof WEAPONS)[Id]["slot"] extends S ? Id : never;
}[WeaponId];
export type Loadout = { [S in Slot]: [InSlot<S>, ...InSlot<S>[]] } & {
  active: Record<Slot, number>;
};
export const starter: Loadout = {
  fists: ["bareFists"],
  blade: ["katana"],
  gun: ["dualPistols"],
  active: { fists: 0, blade: 0, gun: 0 },
};

export function getActiveWeapon<S extends Slot>(
  player: { loadout: Loadout },
  slot: S,
): (typeof WEAPONS)[InSlot<S>];
export function getActiveWeapon({ loadout }: { loadout: Loadout }, slot: Slot) {
  const id = loadout[slot][loadout.active[slot]];
  if (!id || WEAPONS[id].slot !== slot) throw new Error(`Invalid ${slot} selection`);
  return WEAPONS[id];
}

export type Stats = { parryTicks: number; chamberCapacity: number; overdriveRate: number };
export type AbilityId = "doubleDodge" | "extraAirCombo";
export function resolvePlayerBuild(
  base: Stats,
  loadout: Loadout,
  skills: readonly AbilityId[],
  modifiers: Partial<Stats>,
) {
  for (const slot of ["fists", "blade", "gun"] as const) getActiveWeapon({ loadout }, slot);
  const abilities: ReadonlySet<AbilityId> = new Set(skills);
  return { loadout: structuredClone(loadout), stats: { ...base, ...modifiers }, abilities };
}
