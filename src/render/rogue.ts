import { Group } from "three";
import { joint, tailor } from "./parts";
import { makeScarf } from "./scarf";

const black = "#1d1c25",
  pants = "#494554",
  wrap = "#f5e2bc",
  skin = "#d68f65",
  gold = "#f5ac48";
export function makeRogue(enforcer = false) {
  const jacket = enforcer ? "#cf832f" : "#373540";
  const red = enforcer ? "#273a41" : "#ff4215";
  const { shape, band, finish } = tailor();
  const root = new Group(),
    pelvis = joint(root),
    torso = joint(pelvis),
    head = joint(torso, 0, 0.65, -0.025);
  // Wide waistband, harness, cropped flight jacket and high collar.
  shape(pelvis, pants, [
    [-0.11, 0.14, 0.1],
    [-0.045, 0.196, 0.142],
    [0.071, 0.167, 0.116],
  ]);
  band(pelvis, black, 0.055, 0.188, 0.145, 0.068);
  band(pelvis, gold, 0.055, 0.036, 0.014, 0.043, 0, -0.145);
  band(pelvis, red, 0.052, 0.022, 0.025, 0.082, 0.108, 0.116);
  shape(torso, black, [
    [0, 0.154, 0.11],
    [0.25, 0.174, 0.12],
    [0.5, 0.216, 0.114],
  ]);
  shape(torso, jacket, [
    [0.148, 0.2, 0.149],
    [0.19, 0.203, 0.158],
    [0.27, 0.18, 0.13],
    [0.437, 0.242, 0.153],
    [0.519, 0.253, 0.118],
    [0.56, 0.117, 0.094],
  ]);
  band(torso, black, 0.164, 0.206, 0.157, 0.04);
  band(torso, red, 0.144, 0.206, 0.155, 0.012);
  shape(torso, black, [
    [0.17, 0.025, 0.012, 0, -0.156],
    [0.31, 0.028, 0.014, 0, -0.143],
    [0.51, 0.08, 0.02, 0, -0.124],
  ]);
  // Slashed ivory insignia, mirrored by the floor print.
  for (const s of [-1, 0, 1]) {
    shape(
      torso,
      wrap,
      [
        [0.264, 0.022, 0.006, s * 0.064 - 0.042, 0.138],
        [0.435, 0.022, 0.006, s * 0.064 + 0.042, 0.156],
      ],
      6,
    );
  }
  band(torso, red, 0.236, 0.096, 0.007, 0.012, 0, 0.147);
  shape(torso, skin, [
    [0.5, 0.087, 0.087],
    [0.73, 0.071, 0.073],
  ]);
  shape(torso, red, [
    [0.508, 0.136, 0.136],
    [0.57, 0.175, 0.158],
    [0.644, 0.147, 0.137],
  ]);
  shape(torso, "#b72112", [
    [0.51, 0.129, 0.144],
    [0.542, 0.168, 0.157],
    [0.567, 0.172, 0.16],
  ]);
  band(torso, red, 0.621, 0.161, 0.15, 0.033);

  // Tapered jaw, ears, sharp brows and swept ink-black hair.
  if (enforcer) {
    // Padded helmet, smoked visor, respirator and shoulder plates.
    shape(head, black, [
      [-0.046, 0.1, 0.118],
      [0.08, 0.16, 0.17],
      [0.245, 0.17, 0.172],
      [0.31, 0.11, 0.13],
    ]);
    band(head, jacket, 0.235, 0.185, 0.19, 0.083);
    band(head, wrap, 0.136, 0.135, 0.042, 0.042, 0, -0.144);
    band(head, red, 0.03, 0.123, 0.08, 0.12, 0, -0.13);
    for (const s of [-1, 1]) {
      band(head, gold, 0.034, 0.04, 0.047, 0.057, s * 0.097, -0.17);
      band(torso, black, 0.47, 0.147, 0.135, 0.19, s * 0.26);
    }
  } else {
    shape(head, skin, [
      [-0.03, 0.052, 0.064, 0, -0.043],
      [0.041, 0.108, 0.118],
      [0.145, 0.13, 0.135],
      [0.226, 0.08, 0.08],
    ]);
    for (const s of [-1, 1]) {
      band(head, skin, 0.075, 0.027, 0.025, 0.061, s * 0.114, -0.003);
      band(head, gold, 0.041, 0.012, 0.013, 0.023, s * 0.125, -0.011);
      band(head, wrap, 0.079, 0.038, 0.009, 0.02, s * 0.052, -0.115);
      band(head, black, 0.08, 0.012, 0.009, 0.025, s * 0.045, -0.123);
      shape(head, black, [
        [0.087, 0.011, 0.01, s * 0.018, -0.13],
        [0.11, 0.021, 0.011, s * 0.079, -0.114],
      ]);
    }
    band(head, "#75342b", 0.02, 0.031, 0.006, 0.008, 0, -0.113);
    shape(head, black, [
      [0.017, 0.101, 0.077, 0, 0.077],
      [0.144, 0.151, 0.15, 0, 0.028],
      [0.244, 0.128, 0.12],
      [0.282, 0.05, 0.045],
    ]);
    for (let i = 0; i < 12; i++) {
      const a = ((i + 0.4) * Math.PI) / 6,
        x = Math.sin(a),
        z = Math.cos(a);
      const length = 0.182 + 0.054 * Math.sin(7 * i);
      const color = i % 3 === 1 ? "#3d3031" : "#28232b";
      shape(
        head,
        color,
        [
          [0.132, 0.066, 0.058, x * 0.087, z * 0.079],
          [0.216, 0.068, 0.069, x * 0.106, z * 0.103],
          [
            0.253 + 0.067 * Math.sin(i * 4 + 0.95),
            0.002,
            0.002,
            x * length - 0.044,
            z * length + 0.053,
          ],
        ],
        5,
      );
      shape(
        head,
        black,
        [
          [0.06 - 0.067 * z + Math.sin(8 * i) * 0.024, 0.002, 0.002, x * 0.168 + 0.032, z * 0.159],
          [0.18, 0.059, 0.054, x * 0.111, z * 0.122],
        ],
        5,
      );
    }
  }
  function limb(s: number) {
    const arm = joint(torso, s * 0.247, 0.456),
      elbow = joint(arm, 0, -0.302),
      hand = joint(elbow, 0, -0.254);
    shape(arm, jacket, [
      [-0.255, 0.091, 0.09],
      [-0.202, 0.119, 0.117],
      [-0.12, 0.098, 0.1],
      [-0.026, 0.117, 0.116],
      [0.07, 0.087, 0.082],
      [0.089, 0.03, 0.046],
    ]);
    band(arm, black, -0.233, 0.114, 0.114, 0.047);
    band(arm, red, -0.205, 0.119, 0.119, 0.013);
    band(arm, skin, -0.275, 0.064, 0.069, 0.105);
    shape(elbow, skin, [
      [-0.23, 0.047, 0.049],
      [-0.074, 0.069, 0.067],
      [0.035, 0.058, 0.057],
    ]);
    shape(elbow, black, [
      [-0.26, 0.057, 0.055],
      [-0.12, 0.078, 0.077],
    ]);
    for (let i = 0; i < 4; i++)
      band(elbow, wrap, -0.214 + i * 0.032, 0.068 + i * 0.005, 0.067 + i * 0.005, 0.027);
    band(elbow, red, -0.235, 0.066, 0.065, 0.021);
    shape(hand, black, [
      [-0.143, 0.048, 0.055],
      [-0.09, 0.071, 0.075],
      [0, 0.052, 0.049],
    ]);
    band(hand, wrap, -0.073, 0.073, 0.076, 0.047);
    band(hand, skin, -0.118, 0.052, 0.067, 0.035);
    band(hand, black, -0.071, 0.024, 0.044, 0.064, -s * 0.052, -0.036);
    const thigh = joint(pelvis, s * 0.101),
      shin = joint(thigh, 0, -0.44),
      foot = joint(shin, 0, -0.44);
    shape(thigh, pants, [
      [-0.476, 0.082, 0.096],
      [-0.397, 0.115, 0.117],
      [-0.33, 0.099, 0.11],
      [-0.157, 0.129, 0.146],
      [-0.057, 0.118, 0.137],
      [0.03, 0.09, 0.1],
    ]);
    band(thigh, black, -0.166, 0.038, 0.091, 0.155, s * 0.113, 0.016);
    band(thigh, "#665c61", -0.111, 0.041, 0.096, 0.045, s * 0.113, 0.016);
    if (s === 1) band(thigh, red, -0.26, 0.123, 0.131, 0.026);
    shape(shin, pants, [
      [-0.355, 0.079, 0.081],
      [-0.303, 0.109, 0.112],
      [-0.288, 0.088, 0.092],
      [-0.129, 0.121, 0.122, 0, 0.014],
      [-0.077, 0.098, 0.102],
      [0.048, 0.107, 0.111],
    ]);
    band(shin, black, -0.352, 0.084, 0.087, 0.077);
    band(shin, wrap, -0.408, 0.066, 0.063, 0.072);
    shape(foot, black, [
      [-0.071, 0.094, 0.167, 0, -0.06],
      [-0.026, 0.094, 0.166, 0, -0.06],
      [0.038, 0.085, 0.089],
      [0.071, 0.082, 0.08],
    ]);
    band(foot, wrap, -0.079, 0.098, 0.175, 0.034, 0, -0.06);
    band(foot, red, -0.026, 0.075, 0.027, 0.033, 0, 0.094);
    for (let i = 0; i < 3; i++)
      band(foot, wrap, -0.019 + i * 0.016, 0.063, 0.013, 0.012, 0, -0.155 + i * 0.029);
    return { s, thigh, shin, foot, arm, elbow, hand };
  }
  const left = limb(-1),
    right = limb(1);
  const limbs = [left, right];
  let blade: Group | undefined;
  let sheathedHilt: Group | undefined;
  let pistols: [Group, Group] | undefined;
  if (!enforcer) {
    // Hip scabbard (saya) slung across the left waist with exposed hilt when sheathed.
    const scabbard = joint(pelvis, -0.205, 0.03, 0.02);
    scabbard.rotation.set(-0.98, 0.16, 0.14);
    shape(
      scabbard,
      black,
      [
        [-0.82, 0.015, 0.026, 0, 0.045],
        [-0.52, 0.017, 0.029, 0, 0.02],
        [-0.18, 0.018, 0.03, 0, 0.004],
        [0.08, 0.019, 0.031, 0, 0],
      ],
      6,
    );
    band(scabbard, gold, 0.068, 0.022, 0.034, 0.028);
    band(scabbard, red, -0.11, 0.022, 0.034, 0.095);
    band(scabbard, gold, -0.805, 0.018, 0.029, 0.032, 0, 0.044);

    sheathedHilt = joint(scabbard, 0, 0.085, 0);
    band(sheathedHilt, gold, 0.008, 0.042, 0.054, 0.014);
    shape(
      sheathedHilt,
      black,
      [
        [0.015, 0.014, 0.021],
        [0.275, 0.015, 0.022],
      ],
      6,
    );
    for (let i = 0; i < 4; i++) band(sheathedHilt, red, 0.055 + i * 0.052, 0.016, 0.023, 0.022);
    band(sheathedHilt, gold, 0.28, 0.016, 0.024, 0.02);

    // Drawn Katana mounted in the right hand; toggled visible during Blade attacks.
    blade = joint(right.hand, 0, -0.105, -0.02);
    blade.rotation.set(-Math.PI * 0.48, 0, 0);
    blade.visible = false;
    shape(
      blade,
      black,
      [
        [-0.255, 0.014, 0.021],
        [0.0, 0.015, 0.022],
      ],
      6,
    );
    for (let i = 0; i < 4; i++) band(blade, red, -0.21 + i * 0.052, 0.016, 0.023, 0.022);
    band(blade, gold, -0.26, 0.016, 0.024, 0.02);
    band(blade, gold, 0.008, 0.044, 0.058, 0.014);
    band(blade, black, 0.008, 0.033, 0.044, 0.016);
    shape(
      blade,
      "#f6f1e6",
      [
        [0.018, 0.007, 0.025, 0, 0],
        [0.36, 0.0065, 0.024, 0, 0.007],
        [0.72, 0.0055, 0.021, 0, 0.022],
        [0.98, 0.0045, 0.016, 0, 0.045],
        [1.08, 0.002, 0.003, 0, 0.064],
      ],
      6,
    );
    shape(
      blade,
      black,
      [
        [0.018, 0.005, 0.008, 0, 0.019],
        [0.36, 0.0045, 0.007, 0, 0.025],
        [0.72, 0.004, 0.006, 0, 0.038],
        [0.98, 0.003, 0.005, 0, 0.056],
      ],
      6,
    );

    // Compact stylized Dual Pistols mounted in both hands; toggled visible when firing.
    const makePistol = (handJoint: Group) => {
      const gun = joint(handJoint, 0, -0.09, -0.015);
      gun.visible = false;
      // Grip nested in palm, slide + barrel extending along local -Y (forward when arm raises).
      band(gun, black, -0.015, 0.022, 0.048, 0.075, 0, -0.018);
      band(gun, red, -0.015, 0.024, 0.026, 0.034, 0, -0.016);
      band(gun, black, -0.115, 0.024, 0.032, 0.21, 0, 0.034);
      band(gun, "#f5ecd8", -0.12, 0.021, 0.02, 0.195, 0, 0.048);
      band(gun, gold, -0.225, 0.016, 0.018, 0.022, 0, 0.04);
      return gun;
    };
    pistols = [makePistol(left.hand), makePistol(right.hand)];
  }
  finish();
  return {
    root,
    pelvis,
    torso,
    head,
    limbs,
    blade,
    sheathedHilt,
    pistols,
    scarf: enforcer ? () => {} : makeScarf(torso),
  };
}
