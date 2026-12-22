/**
 * The goal in 3D: the four corner brackets of a targeting frame around a
 * floating gem.
 */
const TARGET_FRAME_COLOR = [50, 215, 125];
const TARGET_GEM_COLOR = [190, 255, 215];

function createTargetModel() {
  const frame = [];
  const gem = [];
  const half = 36;
  const length = 20;
  const thick = 7;
  const depth = 5;
  const signs = [-1, 1];

  signs.forEach((sx) => signs.forEach((sy) => {
    const x = sx * half, y = sy * half;
    const bar = (width, height) => addPrism(
      frame,
      TARGET_FRAME_COLOR,
      [[x, y], [x - sx * width, y], [x - sx * width, y - sy * height], [x, y - sy * height]],
      -depth,
      depth
    );
    bar(length, thick);
    bar(thick, length);
  }));

  // Octahedron
  const reach = 15;
  signs.forEach((sx) => signs.forEach((sy) => signs.forEach((sz) => {
    addFace(gem, TARGET_GEM_COLOR, [
      [sx * reach, 0, 0],
      [0, sy * reach * 1.35, 0],
      [0, 0, sz * reach],
    ]);
  })));

  // Marked so the renderer's transform can spin the gem on its own
  gem.forEach(({ points }) => points.forEach((point) => (point.isGem = true)));

  return { frame, gem };
}
