/**
 * Low poly starfighter. The nose points along +x and z is up, toward the camera.
 */
const SHIP_COLORS = {
  hull: [196, 204, 196],
  panel: [138, 156, 166],
  dark: [30, 52, 76],
  glass: [70, 190, 230],
};

function createShipModel() {
  const model = [];
  const { hull, panel, dark, glass } = SHIP_COLORS;

  // Fuselage, narrowing into the nose
  addPrism(model, hull, [[-24, -8], [14, -7], [14, 7], [-24, 8]], -5, 6, 0.3);
  addPrism(model, hull, [[14, -7], [52, -2], [52, 2], [14, 7]], -3, 5, 0.3);
  addPrism(model, glass, [[8, -3], [15, -4], [30, 0], [15, 4], [8, 3]], 3, 9, 0.45);
  addPrism(model, panel, [[-22, -3], [4, -2.5], [4, 2.5], [-22, 3]], 5, 9, 0.3);

  [-1, 1].forEach((side) => {
    const mirror = (outline) => outline.map(([x, y]) => [x, y * side]);
    // Swept wing, tip pod and tail fin
    addPrism(model, panel, mirror([[5, 7], [-14, 39], [-25, 39], [-22, 7]]), -2, 1.5);
    addPrism(model, dark, mirror([[-6, 16], [-13, 30], [-18, 30], [-15, 16]]), 1.5, 2.5);
    addTube(model, hull, { from: -28, to: -8, y: 40 * side, z: 0, radius: 2.8 });
    addPrism(model, panel, mirror([[-23, 5], [-37, 17], [-40, 13], [-33, 4]]), -2, 1);
    // Engine pod with its dark intake and nozzle
    addTube(model, hull, { from: -25, to: 7, y: 10.5 * side, z: 1, radius: 5 });
    addTube(model, dark, { from: 7, to: 9, y: 10.5 * side, z: 1, radius: 3.6 });
    addTube(model, dark, { from: -29, to: -25, y: 10.5 * side, z: 1, radius: 3.8 });
  });

  // Main nozzle
  addTube(model, panel, { from: -32, to: -24, y: 0, z: 0, radius: 6 });
  addTube(model, dark, { from: -38, to: -32, y: 0, z: 0, radius: 4.5 });

  return model;
}
