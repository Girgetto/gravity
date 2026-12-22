/**
 * The crash, in 3D: the ship's own panels tumble away from a low poly fireball,
 * with sparks and a tilted shock wave, all seen in perspective.
 */
const EXPLOSION_RADIUS = 110; // half the side of the square it is drawn in
const EXPLOSION_FOCAL = 260; // distance of the viewer, smaller is more dramatic
// Fire cools from white to deep red
const FIRE_COLORS = [
  [255, 250, 225],
  [255, 214, 90],
  [255, 128, 45],
  [190, 50, 30],
  [85, 45, 45],
];

function randomDirection() {
  const z = Math.random() * 2 - 1;
  const angle = Math.random() * Math.PI * 2;
  const flat = Math.sqrt(1 - z * z);
  return [Math.cos(angle) * flat, Math.sin(angle) * flat, z];
}

// Twenty faced ball of radius 1
function createIcosahedron() {
  const g = (1 + Math.sqrt(5)) / 2;
  const points = [
    [-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0],
    [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g],
    [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1],
  ].map(([x, y, z]) => {
    const length = Math.hypot(x, y, z);
    return [x / length, y / length, z / length];
  });

  return [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ].map((face) => face.map((i) => points[i]));
}

function fireColor(heat) {
  const at = Math.min(Math.max(heat, 0), 0.999) * (FIRE_COLORS.length - 1);
  const i = Math.floor(at);
  return FIRE_COLORS[i].map((c, k) => c + (FIRE_COLORS[i + 1][k] - c) * (at - i));
}

/**
 * @param  {Array} shipModel - triangles of the ship that is blowing up
 * @return {{draw: function(CanvasRenderingContext2D, number, number, number)}}
 * draw(ctx, x, y, progress) paints the blast at progress 0..1
 */
function createExplosion(shipModel) {
  const mesh = createMeshRenderer(EXPLOSION_RADIUS);
  const ball = createIcosahedron();
  const random = (min, max) => min + Math.random() * (max - min);

  const shards = shipModel
    .filter((_, i) => i % 4 === 0)
    .map(({ color, points }) => {
      const center = [0, 1, 2].map((k) => (points[0][k] + points[1][k] + points[2][k]) / 3);
      return {
        color,
        points: points.map((p) => p.map((v, k) => (v - center[k]) * 0.8)),
        start: center.map((v) => v * 0.4),
        velocity: randomDirection().map((v) => v * random(25, 85)),
        spin: [random(-9, 9), random(-9, 9)],
      };
    });

  const puffs = Array.from({ length: 16 }, () => ({
    direction: randomDirection(),
    distance: random(12, 46),
    size: random(6, 13),
    spin: [random(-4, 4), random(-4, 4)],
    heat: random(-0.1, 0.25),
  }));

  const sparks = Array.from({ length: 45 }, () => ({
    velocity: randomDirection().map((v) => v * random(50, 105)),
    color: FIRE_COLORS[Math.floor(Math.random() * 3)],
  }));

  const project = ([x, y, z]) => {
    const scale = EXPLOSION_FOCAL / (EXPLOSION_FOCAL - z);
    return [x * scale, y * scale, z];
  };

  function buildTriangles(progress) {
    const spread = 1 - Math.pow(1 - progress, 2.5); // violent, then slowing
    const triangles = [];

    const addBall = (center, size, spin, color) => {
      ball.forEach((face) => {
        triangles.push({
          color,
          glow: true,
          points: face.map((p) => {
            const turned = rotateY(rotateX(p, spin[0] * progress), spin[1] * progress);
            return turned.map((v, k) => center[k] + v * size);
          }),
        });
      });
    };

    // The core swells and burns out, the puffs carry the fire outwards
    if (progress < 0.5) {
      const size = 26 * Math.sin((progress / 0.5) * Math.PI * 0.85 + 0.2);
      addBall([0, 0, 0], size, [3, 4], fireColor(progress * 1.4));
    }
    puffs.forEach((puff) => {
      const size = puff.size * Math.sin(Math.min(progress * 1.15, 1) * Math.PI);
      if (size <= 0.5) return;
      const center = puff.direction.map((v) => v * puff.distance * spread);
      addBall(center, size, puff.spin, fireColor(progress * 1.1 + puff.heat));
    });

    shards.forEach((shard) => {
      const center = shard.start.map((v, k) => v + shard.velocity[k] * spread);
      triangles.push({
        color: shard.color,
        points: shard.points.map((p) => {
          const turned = rotateY(rotateX(p, shard.spin[0] * progress), shard.spin[1] * progress);
          return turned.map((v, k) => center[k] + v * (1 - progress * 0.5));
        }),
      });
    });

    return triangles;
  }

  function draw(ctx, x, y, progress) {
    const fade = Math.min((1 - progress) * 2.5, 1);
    const spread = 1 - Math.pow(1 - progress, 2.5);

    ctx.save();
    ctx.translate(x, y);

    ctx.globalCompositeOperation = "lighter";
    const flash = ctx.createRadialGradient(0, 0, 0, 0, 0, 90);
    flash.addColorStop(0, `rgba(255, 190, 110, ${0.7 * (1 - progress)})`);
    flash.addColorStop(1, "rgba(255, 90, 30, 0)");
    ctx.fillStyle = flash;
    ctx.fillRect(-90, -90, 180, 180);

    // Shock wave: a ring lying on a tilted plane
    const ring = Array.from({ length: 49 }, (_, i) => {
      const angle = (i / 48) * Math.PI * 2;
      const size = 105 * spread;
      return project(rotateY(rotateX([Math.cos(angle) * size, Math.sin(angle) * size, 0], 1.15), 0.3));
    });
    ctx.beginPath();
    ring.forEach(([px, py]) => ctx.lineTo(px, py));
    ctx.strokeStyle = `rgba(255, 215, 160, ${0.8 * (1 - progress)})`;
    ctx.lineWidth = 1 + 3 * (1 - progress);
    ctx.stroke();

    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = fade;
    mesh.render(buildTriangles(progress), project);
    ctx.drawImage(mesh.canvas, -mesh.radius, -mesh.radius, mesh.radius * 2, mesh.radius * 2);

    // Sparks, bigger and brighter when they fly toward the viewer
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    const tail = Math.max(spread - 0.12, 0);
    sparks.forEach(({ velocity, color }) => {
      const head = project(velocity.map((v) => v * spread));
      const from = project(velocity.map((v) => v * tail));
      ctx.beginPath();
      ctx.moveTo(from[0], from[1]);
      ctx.lineTo(head[0], head[1]);
      ctx.strokeStyle = `rgb(${color.join(",")})`;
      ctx.lineWidth = Math.max(1.6 * (1 + head[2] / 120), 0.5);
      ctx.stroke();
    });

    ctx.restore();
  }

  return { draw };
}
