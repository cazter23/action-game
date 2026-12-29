export const PROP_TYPES = {
  parapet: { solid: true },
};
type PropDef = {
  kind: keyof typeof PROP_TYPES;
  center: [number, number, number];
  size: [number, number, number];
};
export type WaveDef = { spawns: { enemy: string; x: number; z: number }[] };
export type RoomDef = {
  id: string;
  spawn: [number, number];
  focus: [number, number];
  width: number;
  depth: number;
  props: PropDef[];
  waves: WaveDef[];
};
export type StageDef = { id: string; rooms: [RoomDef, ...RoomDef[]] };

export const dojo: StageDef = {
  id: "training",
  rooms: [
    {
      id: "dojo",
      spawn: [0, 3],
      focus: [0, 0],
      width: 24,
      depth: 24,
      waves: [],
      props: [
        { kind: "parapet", center: [0, 0.23, -12], size: [24, 0.46, 0.35] },
        { kind: "parapet", center: [0, 0.23, 12], size: [24, 0.46, 0.35] },
        { kind: "parapet", center: [-12, 0.23, 0], size: [0.35, 0.46, 24] },
        { kind: "parapet", center: [12, 0.23, 0], size: [0.35, 0.46, 24] },
      ],
    },
  ],
};
