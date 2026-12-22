/**
 * Tiny software renderer for the low poly 3D models (ship and target). Models
 * are flat colored triangles, drawn with a depth buffer and lit by the same
 * light as the planets, so no 3D library is needed.
 *
 * Coordinates match the screen: x right, y down, z toward the viewer.
 */
const MESH_SUPERSAMPLE = 2;

// Convex polygon to triangles, all sharing one color
function addFace(triangles, color, points) {
  for (let i = 1; i < points.length - 1; i++) {
    triangles.push({ color, points: [points[0], points[i], points[i + 1]] });
  }
}

/**
 * Extrudes a flat outline between two heights.
 * @param  {Array} outline - [x, y] pairs of a convex polygon
 * @param  {number} taper - how much the top shrinks toward its center (0..1)
 */
function addPrism(triangles, color, outline, bottom, top, taper = 0) {
  const cx = outline.reduce((sum, p) => sum + p[0], 0) / outline.length;
  const cy = outline.reduce((sum, p) => sum + p[1], 0) / outline.length;
  const low = outline.map(([x, y]) => [x, y, bottom]);
  const high = outline.map(([x, y]) => [
    x + (cx - x) * taper,
    y + (cy - y) * taper,
    top,
  ]);
  addFace(triangles, color, low);
  addFace(triangles, color, high);
  for (let i = 0; i < outline.length; i++) {
    const j = (i + 1) % outline.length;
    addFace(triangles, color, [low[i], low[j], high[j], high[i]]);
  }
}

// Eight sided tube lying along the x axis
function addTube(triangles, color, { from, to, y, z, radius }) {
  const ring = (x) => {
    const points = [];
    for (let i = 0; i < 8; i++) {
      const angle = ((i + 0.5) / 8) * Math.PI * 2;
      points.push([x, y + Math.cos(angle) * radius, z + Math.sin(angle) * radius]);
    }
    return points;
  };
  const back = ring(from);
  const front = ring(to);
  addFace(triangles, color, back);
  addFace(triangles, color, front);
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    addFace(triangles, color, [back[i], back[j], front[j], front[i]]);
  }
}

function rotateX([x, y, z], angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  return [x, y * c - z * s, y * s + z * c];
}

function rotateY([x, y, z], angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  return [x * c + z * s, y, z * c - x * s];
}

function rotateZ([x, y, z], angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  return [x * c - y * s, x * s + y * c, z];
}

/**
 * @param  {number} radius - half the side of the square the model is drawn in
 * @return {{radius: number, canvas: HTMLCanvasElement,
 * render: function(Array, function)}} render(triangles, transform) redraws the
 * canvas, moving every model point through transform first
 */
function createMeshRenderer(radius) {
  const size = radius * 2 * MESH_SUPERSAMPLE;
  const half = size / 2;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const image = ctx.createImageData(size, size);
  const depth = new Float32Array(size * size);

  function fill([a, b, c], color, glow) {
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(area) < 1e-6) return;

    // Flat shading: one light level per triangle, taken from its normal
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const normal = normalizeVector(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    const facing = normal[2] < 0 ? -1 : 1;
    const lambert = Math.max(
      facing * (normal[0] * PLANET_LIGHT[0] +
        normal[1] * PLANET_LIGHT[1] +
        normal[2] * PLANET_LIGHT[2]),
      0
    );
    // Glowing things like fire barely darken on the side away from the light
    const light = glow ? 0.75 + lambert * 0.35 : 0.3 + lambert * 0.8;
    const red = color[0] * light, green = color[1] * light, blue = color[2] * light;

    const minX = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
    const maxX = Math.min(size - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
    const minY = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
    const maxY = Math.min(size - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
    const pixels = image.data;

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5, py = y + 0.5;
        // Barycentric weights, all positive inside the triangle
        const wa = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / area;
        const wb = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / area;
        const wc = 1 - wa - wb;
        if (wa < -1e-6 || wb < -1e-6 || wc < -1e-6) continue;

        const index = y * size + x;
        const z = a[2] * wa + b[2] * wb + c[2] * wc;
        if (z <= depth[index]) continue;
        depth[index] = z;

        const offset = index * 4;
        pixels[offset] = red;
        pixels[offset + 1] = green;
        pixels[offset + 2] = blue;
        pixels[offset + 3] = 255;
      }
    }
  }

  function render(triangles, transform) {
    image.data.fill(0);
    depth.fill(-Infinity);
    for (let i = 0; i < triangles.length; i++) {
      const points = triangles[i].points.map((point) => {
        const [x, y, z] = transform(point);
        return [
          half + x * MESH_SUPERSAMPLE,
          half + y * MESH_SUPERSAMPLE,
          z * MESH_SUPERSAMPLE,
        ];
      });
      fill(points, triangles[i].color, triangles[i].glow);
    }
    ctx.putImageData(image, 0, 0);
  }

  return { radius, canvas, render };
}
