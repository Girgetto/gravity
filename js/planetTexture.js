/**
 * Procedural planet surfaces. Every planet gets its own seed, and its surface
 * is computed pixel by pixel from 3D noise sampled on a sphere, then cached on
 * an offscreen canvas so the game loop only has to blit it.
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

// Gas giant: turbulent latitude bands, sometimes with a storm
function createGasSurface(random, fbm, hue, sat) {
  const bands = [];
  for (let i = 0; i < 9; i++) {
    bands.push(hslToRgb(
      hue + (random() - 0.5) * 44,
      sat + random() * 22,
      34 + random() * 44
    ));
  }
  const bandCount = 6 + random() * 6;
  const turbulence = 0.15 + random() * 0.35;
  const storm = random() < 0.65 ? {
    dir: normalizeVector(random() - 0.5, random() - 0.3, 0.8),
    size: 0.16 + random() * 0.16,
    color: hslToRgb(hue + 170 + random() * 40, 42, 66),
  } : null;

  return (x, y, z) => {
    const warp = fbm(x * 2.2, y * 4, z * 2.2, 4) - 0.5;
    const pos = (y + warp * turbulence + 2) * bandCount * 0.5;
    const index = Math.floor(pos);
    const blend = Math.max(0, (pos - index - 0.7) / 0.3);
    let color = mixColor(
      bands[index % bands.length],
      bands[(index + 1) % bands.length],
      blend
    );
    if (storm) {
      const dx = x - storm.dir[0];
      const dy = (y - storm.dir[1]) * 1.8;
      const dz = z - storm.dir[2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) / storm.size + warp;
      if (d < 1) color = mixColor(storm.color, color, d * d);
    }
    return color;
  };
}

// Living world: oceans, continents, polar caps and drifting cloud cover
function createTerraSurface(random, fbm, hue, sat) {
  const deepSea = hslToRgb(hue + 16, sat + 24, 26);
  const shallowSea = hslToRgb(hue, sat + 20, 46);
  const landHue = 40 + random() * 80;
  const lowland = hslToRgb(landHue, 24, 46);
  const highland = hslToRgb(landHue - 18, 20, 32);
  const peak = hslToRgb(46, 30, 80);
  const ice = hslToRgb(46, 42, 89);
  const seaLevel = 0.47 + random() * 0.09;
  const scale = 1.6 + random() * 1.2;
  const capLine = 0.72 + random() * 0.2;
  const cloudCover = 0.52 + random() * 0.14;

  return (x, y, z) => {
    const height = fbm(x * scale, y * scale, z * scale, 5);
    let color;
    if (height < seaLevel) {
      color = mixColor(shallowSea, deepSea, (seaLevel - height) * 9);
    } else {
      const rise = (height - seaLevel) * 7;
      color = rise < 0.7
        ? mixColor(lowland, highland, rise / 0.7)
        : mixColor(highland, peak, (rise - 0.7) * 1.6);
    }
    if (Math.abs(y) + (height - 0.5) * 0.5 > capLine) color = ice;
    const cloud = fbm(x * 2.4 + 31, y * 5.5, z * 2.4, 4);
    return mixColor(color, ice, (cloud - cloudCover) * 5);
  };
}

// Dense rock: mottled crust, craters and glowing or dark fissures
function createRockSurface(random, fbm, hue, sat) {
  const dark = hslToRgb(hue - 8, sat, 24);
  const base = hslToRgb(hue, sat + 4, 44);
  const pale = hslToRgb(hue + 12, sat - 8, 62);
  const molten = random() < 0.4;
  const fissure = molten ? hslToRgb(30, 95, 60) : hslToRgb(hue - 10, sat, 16);
  const craters = [];
  const craterCount = 14 + Math.floor(random() * 22);
  for (let i = 0; i < craterCount; i++) {
    craters.push({
      dir: normalizeVector(random() - 0.5, random() - 0.5, random() - 0.3),
      size: 0.06 + Math.pow(random(), 2.5) * 0.3,
    });
  }

  return (x, y, z) => {
    const crust = fbm(x * 2.6, y * 2.6, z * 2.6, 5);
    let color = crust < 0.5
      ? mixColor(dark, base, (crust - 0.3) * 5)
      : mixColor(base, pale, (crust - 0.5) * 5);

    const vein = Math.abs(fbm(x * 2 + 11, y * 2, z * 2 + 23, 4) - 0.5);
    if (vein < 0.022) color = mixColor(fissure, color, vein / 0.022);

    for (let i = 0; i < craters.length; i++) {
      const c = craters[i];
      const dx = x - c.dir[0], dy = y - c.dir[1], dz = z - c.dir[2];
      const d2 = dx * dx + dy * dy + dz * dz;
      const reach = c.size * 1.25;
      if (d2 > reach * reach) continue;
      const d = Math.sqrt(d2) / c.size;
      // +1 on the side of the crater facing the light, -1 on the far side
      const facing = (dx * PLANET_LIGHT[0] + dy * PLANET_LIGHT[1]) /
        (Math.sqrt(d2) || 1);
      if (d < 0.8) {
        color = mixColor(color, dark, 0.45 + facing * 0.45);
      } else if (d < 1) {
        color = mixColor(color, dark, 0.25);
        color = mixColor(color, pale, -facing);
      } else {
        color = mixColor(color, pale, (1.25 - d) * 4 * (0.4 + facing * 0.6));
      }
    }
    return color;
  };
}

/**
 * @param  {number} radius - on-screen radius of the planet
 * @param  {string} type - "gas", "terra" or "rock"
 * @param  {number} seed - same seed, same planet
 * @param  {number} hue - base tint of the planet class
 * @param  {number} sat - base saturation of the planet class
 * @return {HTMLCanvasElement} a lit, shaded disk of side 2 * radius
 */
function generatePlanetTexture({ radius, type, seed, hue, sat }) {
  const random = createRandom(seed);
  const fbm = createNoise(random);
  const builders = {
    gas: createGasSurface,
    terra: createTerraSurface,
    rock: createRockSurface,
  };
  const surface = builders[type](random, fbm, hue + (random() - 0.5) * 24, sat);

  // Supersample small planets so their detail stays smooth
  const size = Math.ceil(radius * 2 * (radius < 60 ? 2 : 1));
  const half = size / 2;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const image = ctx.createImageData(size, size);

  // Random axis tilt, applied to the point where the noise is sampled
  const roll = (random() - 0.5) * 1.2;
  const pitch = (random() - 0.5) * 0.9;
  const cosR = Math.cos(roll), sinR = Math.sin(roll);
  const cosP = Math.cos(pitch), sinP = Math.sin(pitch);

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const nx = (px + 0.5 - half) / half;
      const ny = (py + 0.5 - half) / half;
      const d = Math.sqrt(nx * nx + ny * ny);
      const coverage = Math.min((1 - d) * half + 0.5, 1);
      if (coverage <= 0) continue;

      const nz = Math.sqrt(Math.max(1 - d * d, 0));
      const x = nx * cosR - ny * sinR;
      const rolledY = nx * sinR + ny * cosR;
      const y = rolledY * cosP - nz * sinP;
      const z = rolledY * sinP + nz * cosP;
      const color = surface(x, y, z);

      const lambert = Math.max(
        nx * PLANET_LIGHT[0] + ny * PLANET_LIGHT[1] + nz * PLANET_LIGHT[2],
        0
      );
      // Half smooth, half stepped: round, but still cel shaded like the ship
      const stepped = Math.floor(lambert * 4 + 0.5) / 4;
      const light = 0.22 + (lambert + stepped) * 0.52;

      const offset = (py * size + px) * 4;
      image.data[offset] = color[0] * light;
      image.data[offset + 1] = color[1] * light;
      image.data[offset + 2] = color[2] * light;
      image.data[offset + 3] = coverage * 255;
    }
  }

  ctx.putImageData(image, 0, 0);
  return canvas;
}
