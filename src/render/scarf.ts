import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  type Group,
  Mesh,
  MeshBasicMaterial,
} from "three";

// A folded cloth strip with ink selvages. Waves travel from the knot to the tip.
export function makeScarf(torso: Group) {
  const geometry = new BufferGeometry(),
    segments = 22;
  const edges = [-1, -0.89, -0.58, 0.54, 0.88, 1];
  const positions = new Float32BufferAttribute(
    new Float32Array((segments + 1) * edges.length * 3),
    3,
  );
  geometry.setAttribute("position", positions);
  const indices: number[] = [];
  const colors = ["#211621", "#ff7232", "#ff3911", "#b51d12", "#211621"];
  for (let column = 0; column < edges.length - 1; column++) {
    const offset = indices.length;
    for (let i = 0; i < segments; i++) {
      const a = i * edges.length + column,
        b = a + edges.length;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
    geometry.addGroup(offset, indices.length - offset, column);
  }
  geometry.setIndex(indices);
  const scarf = new Mesh(
    geometry,
    colors.map((color) => new MeshBasicMaterial({ color, side: DoubleSide })),
  );
  scarf.frustumCulled = false;
  torso.add(scarf);
  return (time: number, run: number, turn: number, twistY: number) => {
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const wave = Math.sin(8 * t - time * 5.5);
      const twist = 0.44 * Math.sin(6 * t - time * 3) - 0.22;
      const width = 0.074 * (1 + 0.12 * wave);
      for (const [j, edge] of edges.entries()) {
        const u = t - (i === segments ? 0.022 * (1 - edge) : 0);
        const fold = width * edge;
        const x =
          -0.076 - u * (1.02 - 0.4 * run + twistY * 0.54) + 0.065 * u * wave - turn * u * u * 0.34;
        const y = 0.604 - u * (0.36 + 0.025 * run) + 0.125 * u * wave;
        const z = 0.126 + u * (0.39 + run * 0.6) + 0.075 * u * Math.cos(8 * u - time * 4);
        positions.setXYZ(
          i * edges.length + j,
          x + fold * Math.sin(twist),
          y + fold * Math.cos(twist),
          z + 0.3 * fold,
        );
      }
    }
    positions.needsUpdate = true;
  };
}
