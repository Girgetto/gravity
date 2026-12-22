/**
 * Bent space: a faint grid that every planet drags towards itself, visible only
 * as far as that planet's gravity reaches. The stars are bent the same way.
 */
const WARP_STRENGTH = 0.8; // below 1, so a single well never folds the grid
const WARP_CELL = 36; // distance between grid lines
const WARP_STEP = 9; // length of the straight pieces that make up a curve
const WARP_COLOR = "150, 185, 235";
const WARP_ALPHA = 0.34;
const WARP_PULL_ALPHA = 0.45; // extra light on a well that grips the ship
const WARP_SHADES = 12;

// Where a point of flat space ends up once the planets have bent it. `depth` is
// 0 out of every planet's reach and grows towards a planet.
function warpPoint(x, y, planets) {
  let warpedX = x;
  let warpedY = y;
  let depth = 0;

  for (const planet of planets) {
    const reach = planet.gravityInfluenceRadius;
    const diffX = planet.posX - x;
    const diffY = planet.posY - y;
    const t = Math.hypot(diffX, diffY) / reach;
    if (t >= 1) continue;

    // Fades to nothing, without a visible edge, at the limit of the reach
    const fade = (1 - t) * (1 - t);
    warpedX += diffX * WARP_STRENGTH * fade;
    warpedY += diffY * WARP_STRENGTH * fade;
    depth += (1 - t) * Math.sqrt(1 - t);
  }

  return { x: warpedX, y: warpedY, depth };
}

// The whole bent grid for these planets, on a canvas of its own
function renderWarpGrid(width, height, planets, alpha) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  const shades = Array.from({ length: WARP_SHADES }, () => new Path2D());
  // Lines start off screen so that the wells can pull them into view
  const margin = WARP_CELL * 4;

  const addLine = (pointAt, length) => {
    let previous = null;
    for (let along = -margin; along <= length + margin; along += WARP_STEP) {
      const [x, y] = pointAt(along);
      const point = warpPoint(x, y, planets);
      if (previous) {
        const depth = Math.min((previous.depth + point.depth) / 2, 1);
        const shade = Math.ceil(depth * WARP_SHADES) - 1;
        if (shade >= 0) {
          shades[shade].moveTo(previous.x, previous.y);
          shades[shade].lineTo(point.x, point.y);
        }
      }
      previous = point;
    }
  };

  for (let x = WARP_CELL / 2 - margin; x <= width + margin; x += WARP_CELL) {
    addLine((y) => [x, y], height);
  }
  for (let y = WARP_CELL / 2 - margin; y <= height + margin; y += WARP_CELL) {
    addLine((x) => [x, y], width);
  }

  ctx.lineWidth = 1;
  shades.forEach((path, shade) => {
    ctx.strokeStyle = `rgba(${WARP_COLOR}, ${(alpha * (shade + 1)) / WARP_SHADES})`;
    ctx.stroke(path);
  });

  return canvas;
}

function SpaceWarp(ctx, canvas) {
  this.ctx = ctx;
  this.canvas = canvas;
  this.planets = null;
}

// Planets never move, so the grids are drawn once for each level
SpaceWarp.prototype.prepare = function (planets) {
  const { width, height } = this.canvas;
  this.planets = planets;
  this.grid = renderWarpGrid(width, height, planets, WARP_ALPHA);
  this.pullGrids = planets.map((planet) =>
    renderWarpGrid(width, height, [planet], WARP_PULL_ALPHA)
  );
};

SpaceWarp.prototype.draw = function (planets) {
  if (planets !== this.planets) this.prepare(planets);

  this.ctx.save();
  this.ctx.drawImage(this.grid, 0, 0);
  planets.forEach((planet, i) => {
    const pull = Math.max(Math.min(planet.pullStrength || 0, 1), 0);
    if (pull <= 0.02) return;
    this.ctx.globalAlpha = Math.sqrt(pull);
    this.ctx.drawImage(this.pullGrids[i], 0, 0);
  });
  this.ctx.restore();
};
