import { bareFists } from "./bareFists";
import { dualPistols } from "./dualPistols";
import { katana } from "./katana";

export type MeleeSlot = "fists" | "blade";
export type WeaponSlot = "fists" | "blade" | "gun";
export type HitFeel = "blunt" | "blade" | "shot";
export type MoveAnim =
  "strike" | "hook" | "heavy" | "slash" | "launch" | "spin" | "knee" | "airCross" | "slam";
export type TrailStyle =
  "slash" | "slashBack" | "spin" | "launch" | "slam" | "airSlash" | "airSlashBack" | "airFinish";
export type HitReaction = "stagger" | "knockdown" | "launch" | "juggle" | "slam";
export type HitShape =
  | { readonly kind: "capsule"; readonly reach: number; readonly radius: number }
  | { readonly kind: "arc"; readonly reach: number; readonly halfAngle: number };
export type MeleeMove = {
  readonly name: string;
  readonly damage: number;
  readonly side: -1 | 1;
  readonly startup: number;
  readonly recovery: number;
  readonly stop: number;
  readonly force: number;
  readonly push: number;
  readonly stepForward?: number;
  readonly arc?: true;
  readonly hitShape: HitShape;
  readonly reaction: HitReaction;
  readonly guardBreak?: boolean;
  readonly anim?: MoveAnim;
  readonly trail?: TrailStyle;
  readonly pushTicks?: number;
  readonly liftVy?: number;
  readonly airHangTicks?: number;
  readonly hoverVy?: number;
  readonly playerHangTicks?: number;
};
export type MeleeWeapon = {
  readonly slot: MeleeSlot;
  readonly feel: HitFeel;
  readonly name: string;
  readonly range: number;
  readonly standOff: number;
  readonly hold: number;
  readonly pursueVy?: number;
  readonly airZip?: true;
  readonly groundZip?: Pick<MeleeMove, "name" | "startup">;
  readonly airHold?: number;
  readonly chain: readonly [MeleeMove, ...MeleeMove[]];
  readonly heavy: Omit<MeleeMove, "side">;
  readonly airChain?: readonly [MeleeMove, ...MeleeMove[]];
  readonly airHeavy?: Omit<MeleeMove, "side"> & {
    readonly plungeSpeed: number;
    readonly shockwaveRadius: number;
    readonly landingRecovery: number;
    readonly bounce?: true;
  };
};
export type GunShot = {
  readonly name: string;
  readonly damage: number;
  readonly startup: number;
  readonly recovery: number;
  readonly cooldown: number;
  readonly stop: number;
  readonly force: number;
  readonly push: number;
  readonly pushTicks?: number;
  readonly cost: number;
  readonly maxTargets: number;
  readonly reaction: HitReaction;
  readonly interruptCyan?: boolean;
  readonly liftVy?: number;
  readonly airHangTicks?: number;
  readonly hoverVy?: number;
  readonly playerHangTicks?: number;
};
export type GunWeapon = {
  readonly slot: "gun";
  readonly feel: HitFeel;
  readonly name: string;
  readonly range: number;
  readonly hold: number;
  readonly maxAirShots: number;
  readonly tap: GunShot;
  readonly burst: GunShot;
};

export const meleeSlots: readonly MeleeSlot[] = ["fists", "blade"];

export function isMeleeWeapon(weapon: { readonly slot: string }): weapon is MeleeWeapon {
  return "chain" in weapon;
}
export function isGunWeapon(weapon: { readonly slot: string }): weapon is GunWeapon {
  return "tap" in weapon;
}

export const WEAPONS = {
  bareFists,
  katana,
  dualPistols,
} as const;

export type WeaponId = keyof typeof WEAPONS;
export type WeaponDef = (typeof WEAPONS)[WeaponId];
type Slot = WeaponSlot;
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
