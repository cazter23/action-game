import {
  BackSide,
  type BufferGeometry,
  DataTexture,
  InstancedMesh,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  NearestFilter,
  type Object3D,
  RedFormat,
  Texture,
} from "three";
import type { WeaponId } from "../sim/weapons";

export type CosmeticLoadout = {
  outfitId: string;
  inkPaletteId: string;
  trailStyleId: string;
  weaponSkins: Partial<Record<WeaponId, string>>;
};
export const defaultLook: CosmeticLoadout = {
  outfitId: "rogue",
  inkPaletteId: "vermilion",
  trailStyleId: "brush",
  weaponSkins: {},
};

export function disposeScene(root: Object3D) {
  const resources = new Set<Material | Texture | BufferGeometry>();
  function texture(value: unknown) {
    if (value instanceof Texture) resources.add(value);
  }
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    resources.add(node.geometry);
    const materials: Material[] = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of materials) {
      if (material.userData.appLifetime) continue;
      resources.add(material);
      for (const value of Object.values(material)) texture(value);
      if ("uniforms" in material) {
        for (const uniform of Object.values(
          material.uniforms as Record<string, { value: unknown }>,
        ))
          texture(uniform.value);
      }
    }
    if (node instanceof InstancedMesh) node.dispose();
  });
  for (const resource of resources) if (!resource.userData.appLifetime) resource.dispose();
  root.clear();
}

export function characterMaterials() {
  const bands = new DataTexture(new Uint8Array([0, 78, 230]), 3, 1, RedFormat);
  bands.minFilter = bands.magFilter = NearestFilter;
  bands.needsUpdate = true;
  return {
    fill: new MeshToonMaterial({ vertexColors: true, gradientMap: bands }),
    ink: new MeshBasicMaterial({ color: "#100e16", side: BackSide }),
  };
}
