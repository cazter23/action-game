import { BufferGeometry, Color, Float32BufferAttribute, Group, Mesh } from "three";
import { characterMaterials } from "./assets";

export function joint(parent: Group, x = 0, y = 0, z = 0) {
  const child = new Group();
  child.position.set(x, y, z);
  parent.add(child);
  return child;
}

// Each part is a stack of elliptical sections in joint-local metres.
// Batch all the tailoring on one bone into a single surface and ink hull.
type Section = [y: number, halfWidth: number, halfDepth: number, x?: number, z?: number];
export function tailor() {
  const { fill, ink } = characterMaterials();
  const parts = new Map<Group, { positions: number[]; colors: number[]; indices: number[] }>();
  function shape(parent: Group, tint: string, sections: Section[], sides = 10) {
    const data = parts.get(parent) ?? { positions: [], colors: [], indices: [] };
    parts.set(parent, data);
    const { positions, colors, indices } = data;
    const color = new Color(tint);
    const start = positions.length / 3;
    for (const [y, w, d, x = 0, z = 0] of sections) {
      const base = positions.length / 3;
      for (let i = 0; i < sides; i++) {
        const angle = (i * Math.PI * 2) / sides;
        positions.push(x + w * Math.sin(angle), y, z + d * Math.cos(angle));
        colors.push(color.r, color.g, color.b);
        const a = base + i,
          b = base + ((i + 1) % sides);
        if (base > start) indices.push(a - sides, b - sides, a, b - sides, b, a);
      }
    }
    const end = positions.length / 3 - sides;
    for (let i = 1; i < sides - 1; i++) {
      indices.push(start, start + i + 1, start + i, end, end + i, end + i + 1);
    }
  }
  function band(
    parent: Group,
    tint: string,
    y: number,
    w: number,
    d: number,
    h: number,
    x = 0,
    z = 0,
  ) {
    shape(parent, tint, [
      [y - h / 2, w, d, x, z],
      [y + h / 2, w, d, x, z],
    ]);
  }
  function finish() {
    for (const [bone, { positions, colors, indices }] of parts) {
      const geometry = new BufferGeometry();
      geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
      geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      const mesh = new Mesh(geometry, fill);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const hull = geometry.clone();
      const points = hull.getAttribute("position"),
        normals = hull.getAttribute("normal");
      for (let i = 0; i < points.count; i++) {
        points.setXYZ(
          i,
          points.getX(i) + normals.getX(i) * 0.006,
          points.getY(i) + normals.getY(i) * 0.006,
          points.getZ(i) + normals.getZ(i) * 0.006,
        );
      }
      bone.add(mesh, new Mesh(hull, ink));
    }
    parts.clear();
  }
  return { shape, band, finish };
}
