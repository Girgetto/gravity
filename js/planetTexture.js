/**
 * Procedural spinning planets. Every planet gets its own seed. Its surface is
 * built once from 3D noise into a map that wraps around a sphere, and each
 * frame that map is projected back onto a lit disk at the current spin angle.
 */
const PLANET_LIGHT = normalizeVector(-0.55, -0.55, 0.63);

function normalizeVector(x, y, z) {
  const length = Math.sqrt(x * x + y * y + z * z) || 1;
  return [x / length, y / length, z / length];
}

// Small seeded PRNG (mulberry32), so a seed always rebuilds the same planet
function createRandom(seed) {
  let state = seed >>> 0;
  return function () {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 3D value noise in 0..1, summed over several octaves (fbm)
function createNoise(random) {
  const table = new Float32Array(256);
  const perm = new Uint8Array(512);
  for (let i = 0; i < 256; i++) {
    table[i] = random();
    perm[i] = i;
  }
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const swap = perm[i];
    perm[i] = perm[j];
    perm[j] = swap;
  }
  for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];

  const lerp = (a, b, t) => a + (b - a) * t;
  const value = (x, y, z) => table[perm[perm[perm[x] + y] + z]];

  function noise(x, y, z) {
    const fx = Math.floor(x), fy = Math.floor(y), fz = Math.floor(z);
    const x0 = fx & 255, y0 = fy & 255, z0 = fz & 255;
    const x1 = (x0 + 1) & 255, y1 = (y0 + 1) & 255, z1 = (z0 + 1) & 255;
    let u = x - fx, v = y - fy, w = z - fz;
    u = u * u * (3 - 2 * u);
    v = v * v * (3 - 2 * v);
    w = w * w * (3 - 2 * w);
    return lerp(
      lerp(
        lerp(value(x0, y0, z0), value(x1, y0, z0), u),
        lerp(value(x0, y1, z0), value(x1, y1, z0), u),
        v
      ),
      lerp(
        lerp(value(x0, y0, z1), value(x1, y0, z1), u),
        lerp(value(x0, y1, z1), value(x1, y1, z1), u),
        v
      ),
      w
    );
  }

  return function fbm(x, y, z, octaves) {
    let sum = 0, amplitude = 0.5, total = 0;
    for (let i = 0; i < octaves; i++) {
      sum += noise(x, y, z) * amplitude;
      total += amplitude;
      amplitude *= 0.5;
      x = x * 2.03 + 17.1;
      y = y * 2.03 + 9.2;
      z = z * 2.03 + 5.7;
    }
    return sum / total;
  };
}

function hslToRgb(hue, sat, lit) {
  const s = Math.max(0, Math.min(sat, 100)) / 100;
  const l = Math.max(0, Math.min(lit, 100)) / 100;
  const a = s * Math.min(l, 1 - l);
  const channel = (n) => {
    const k = (n + (((hue % 360) + 360) % 360) / 30) % 12;
    return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return [channel(0), channel(8), channel(4)];
}

function mixColor(a, b, t) {
  const k = Math.max(0, Math.min(t, 1));
  return [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k,
  ];
}

// Turns a signed distance from an edge into 0..1, so flat shapes stay smooth
function softEdge(distance, width) {
  return Math.max(0, Math.min(distance / width + 0.5, 1));
}

// Gas giant: a few calm bands and one oval storm
function createGasSurface(random, fbm, hue, sat) {
  const tones = [
    hslToRgb(hue, sat + 14, 44),
    hslToRgb(hue - 8, sat + 8, 58),
    hslToRgb(hue + 6, sat, 74),
  ];
  const bandCount = 2.5 + random() * 2.5;
  const storm = normalizeVector(random() - 0.5, random() * 0.8 - 0.4, random() - 0.5);
  const stormSize = 0.2 + random() * 0.12;
  const stormColor = hslToRgb(hue + 180, 36, 70);

  return (x, y, z) => {
    const warp = fbm(x * 1.6, y * 2.5, z * 1.6, 3) - 0.5;
    const pos = (y + warp * 0.3 + 2) * bandCount;
    const index = Math.floor(pos);
    let color = mixColor(
      tones[index % tones.length],
      tones[(index + 1) % tones.length],
      softEdge(pos - index - 0.96, 0.08)
    );
    const dx = x - storm[0], dy = (y - storm[1]) * 1.8, dz = z - storm[2];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    color = mixColor(color, stormColor, softEdge(stormSize - d, 0.03));
    return color;
  };
}

// Ocean world: flat continents on a flat sea
function createTerraSurface(random, fbm, hue, sat) {
  const sea = hslToRgb(hue + 8, sat + 22, 42);
  const land = hslToRgb(90 + random() * 60, 28, 62);
  const seaLevel = 0.5 + random() * 0.06;
  const scale = 1.3 + random() * 0.7;

  return (x, y, z) => {
    const height = fbm(x * scale, y * scale, z * scale, 4);
    return mixColor(sea, land, softEdge(height - seaLevel, 0.012));
  };
}

// Dense rock: one crust color, darker plains and a handful of craters
function createRockSurface(random, fbm, hue, sat) {
  const base = hslToRgb(hue, sat + 8, 56);
  const plain = hslToRgb(hue - 6, sat + 6, 46);
  const hollow = hslToRgb(hue - 8, sat + 4, 34);
  const craters = [];
  const craterCount = 8 + Math.floor(random() * 8);
  for (let i = 0; i < craterCount; i++) {
    craters.push({
      dir: normalizeVector(random() - 0.5, random() - 0.5, random() - 0.5),
      size: 0.08 + random() * random() * 0.24,
    });
  }

  return (x, y, z) => {
    const crust = fbm(x * 1.7, y * 1.7, z * 1.7, 3);
    let color = mixColor(base, plain, softEdge(crust - 0.53, 0.012));
    for (let i = 0; i < craters.length; i++) {
      const c = craters[i];
      const dx = x - c.dir[0], dy = y - c.dir[1], dz = z - c.dir[2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      color = mixColor(color, hollow, softEdge(c.size - d, 0.02));
    }
    return color;
  };
}

// Samples the surface on a longitude / latitude grid. Both sides are powers of
// two so the longitude can wrap with a bit mask while the planet spins.
function buildSurfaceMap(surface, width, height) {
  const data = new Uint8ClampedArray(width * height * 3);
  for (let v = 0; v < height; v++) {
    const lat = ((v + 0.5) / height - 0.5) * Math.PI;
    const y = Math.sin(lat);
    const ring = Math.cos(lat);
    for (let u = 0; u < width; u++) {
      const lon = (u / width) * Math.PI * 2;
      const color = surface(Math.sin(lon) * ring, y, Math.cos(lon) * ring);
      data.set(color, (v * width + u) * 3);
    }
  }
  return data;
}

/**
 * @param  {number} radius - on-screen radius of the planet
 * @param  {string} type - "gas", "terra" or "rock"
 * @param  {number} seed - same seed, same planet
 * @param  {number} hue - base tint of the planet class
 * @param  {number} sat - base saturation of the planet class
 * @return {{canvas: HTMLCanvasElement, render: function(number)}} a square of
 * side 2 * radius, redrawn by render(turns) where 1 turn is a full rotation
 */
function createSpinningPlanet({ radius, type, seed, hue, sat }) {
  const random = createRandom(seed);
  const fbm = createNoise(random);
  const builders = {
    gas: createGasSurface,
    terra: createTerraSurface,
    rock: createRockSurface,
  };
  const surface = builders[type](random, fbm, hue + (random() - 0.5) * 24, sat);

  let width = 64;
  while (width < radius * 4 && width < 512) width *= 2;
  const height = width / 2;
  const map = buildSurfaceMap(surface, width, height);

  // Supersample small planets so their detail stays smooth
  const size = Math.ceil(radius * 2 * (radius < 30 ? 2 : 1));
  const half = size / 2;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const image = ctx.createImageData(size, size);

  // Random tilt of the spin axis
  const roll = (random() - 0.5) * 0.9;
  const pitch = 0.15 + random() * 0.35;
  const cosR = Math.cos(roll), sinR = Math.sin(roll);
  const cosP = Math.cos(pitch), sinP = Math.sin(pitch);

  // Which part of the map each pixel sees, and how lit it is, never changes
  // while spinning (only the longitude shifts), so work it out once.
  const offsets = new Int32Array(size * size);
  const columns = new Float32Array(size * size);
  const rows = new Float32Array(size * size);
  const lights = new Float32Array(size * size);
  let count = 0;

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const nx = (px + 0.5 - half) / half;
      const ny = (py + 0.5 - half) / half;
      const d = Math.sqrt(nx * nx + ny * ny);
      const coverage = Math.min((1 - d) * half + 0.5, 1);
      if (coverage <= 0) continue;

      const scale = d > 1 ? 1 / d : 1;
      const sx = nx * scale;
      const sy = ny * scale;
      const nz = Math.sqrt(Math.max(1 - sx * sx - sy * sy, 0));
      const x = sx * cosR - sy * sinR;
      const rolledY = sx * sinR + sy * cosR;
      const y = rolledY * cosP - nz * sinP;
      const z = rolledY * sinP + nz * cosP;

      const lambert = Math.max(
        sx * PLANET_LIGHT[0] + sy * PLANET_LIGHT[1] + nz * PLANET_LIGHT[2],
        0
      );
      const lat = Math.asin(Math.max(-1, Math.min(y, 1)));

      offsets[count] = (py * size + px) * 4;
      columns[count] = (Math.atan2(x, z) / (Math.PI * 2) + 1) * width;
      rows[count] = Math.max(
        0,
        Math.min((lat / Math.PI + 0.5) * height - 0.5, height - 1.001)
      );
      lights[count] = 0.3 + lambert * 0.8;
      image.data[offsets[count] + 3] = coverage * 255;
      count++;
    }
  }

  const mask = width - 1;

  function render(turns) {
    const shift = (turns - Math.floor(turns)) * width;
    const pixels = image.data;
    for (let i = 0; i < count; i++) {
      // Bilinear sample of the surface map
      const u = columns[i] + shift;
      const v = rows[i];
      const u0 = u | 0, v0 = v | 0;
      const fu = u - u0, fv = v - v0;
      const left = u0 & mask, right = (u0 + 1) & mask;
      const top = v0 * width, bottom = top + width;
      const a = (top + left) * 3, b = (top + right) * 3;
      const c = (bottom + left) * 3, d = (bottom + right) * 3;
      const light = lights[i];
      const offset = offsets[i];
      for (let k = 0; k < 3; k++) {
        const upper = map[a + k] + (map[b + k] - map[a + k]) * fu;
        const lower = map[c + k] + (map[d + k] - map[c + k]) * fu;
        pixels[offset + k] = (upper + (lower - upper) * fv) * light;
      }
    }
    ctx.putImageData(image, 0, 0);
  }

  render(0);
  return { canvas, render };
}
