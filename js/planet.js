/**
 * @param  {number} posX - of planet
 * @param  {number} posY - of planet
 * @param  {number} radius - of planet
 * @param  {number} density - of planet
 * @param  {number} [seed] - of the generated surface, random when omitted
 */
const BASE_PLANET_RADIUS = 50;
const BASE_PLANET_DENSITY = Math.pow(10, 6);
const BASE_PLANET_MASS =
  Math.PI * Math.pow(BASE_PLANET_RADIUS, 2) * BASE_PLANET_DENSITY;
const BASE_GRAVITY_INFLUENCE_RADIUS = 420;

// Shared line-work colors sampled from the spaceship sprite, so every planet
// looks like it was inked by the same hand that drew the ship.
const PLANET_INK = "hsl(216, 42%, 12%)";
const PLANET_CREAM = "hsl(46, 42%, 89%)";

function Planet({ posX, posY, radius, density, seed }) {
  this.posX = posX;
  this.posY = posY;
  this.originalRadius = radius;
  this.radius = radius;
  this.area = Math.PI * Math.pow(this.originalRadius, 2);
  this.density = density;
  this.mass = this.area * this.density;

  const massRatio = BASE_PLANET_MASS
    ? this.mass / BASE_PLANET_MASS
    : 1;
  const massFactor = Math.sqrt(Math.max(massRatio, 0));

  this.radius = Math.max(this.originalRadius * massFactor, 5);
  this.gravityInfluenceRadius = Math.max(
    BASE_GRAVITY_INFLUENCE_RADIUS * massFactor,
    this.radius
  );
  this.colorProfile = generatePlanetColorProfile(this.density);
  this.seed = seed === undefined
    ? Math.floor(Math.random() * 4294967296)
    : seed;
  this.texture = generatePlanetTexture({
    radius: this.radius,
    type: this.colorProfile.type,
    seed: this.seed,
    hue: this.colorProfile.hue,
    sat: this.colorProfile.sat,
  });
  this.frame = Math.floor(Math.random() * 200);
  // How hard this planet is currently pulling the ship (0..1), set each tick
  // by the ship's gravity pass and used to make the well visibly react.
  this.pullStrength = 0;
}

function generatePlanetColorProfile(density) {
  const densityRatio = density / BASE_PLANET_DENSITY;
  const clampedRatio = Math.max(Math.min(densityRatio, 2.5), 0.2);

  // Density picks the kind of world and its tint: light worlds are steel blue
  // gas giants, mid worlds have teal oceans, dense worlds are rust-bronze rock,
  // all muted to sit alongside the ship's navy/slate/cream military palette.
  let type, hue, sat, lit;
  if (clampedRatio < 0.85) {
    type = "gas"; hue = 211; sat = 26; lit = 58;
  } else if (clampedRatio < 1.5) {
    type = "terra"; hue = 194; sat = 18; lit = 54;
  } else {
    type = "rock"; hue = 24; sat = 36; lit = 50;
  }

  return {
    type,
    hue,
    sat,
    ink: PLANET_INK,
    cream: PLANET_CREAM,
    dark:    `hsl(${hue}, ${sat + 8}%, ${lit - 20}%)`,
    metal:   `hsl(${hue}, ${Math.round(sat * 0.55)}%, 42%)`,
    glow:    `hsl(${hue}, 55%, 68%)`,
    halo:    (a) => `hsla(${hue}, 45%, 72%, ${a})`,
  };
}

Planet.prototype.draw = function (ctx) {
  this.frame++;

  const { posX, posY, radius } = this;
  const cp = this.colorProfile;

  const pull = Math.max(Math.min(this.pullStrength || 0, 1), 0);

  // 1. Gravity influence ring — animated dashed line that wakes up and spins
  // faster while the planet is actively pulling the ship.
  ctx.save();
  ctx.beginPath();
  ctx.globalAlpha = 0.3 + pull * 0.45;
  ctx.strokeStyle = cp.glow;
  ctx.shadowColor = cp.glow;
  ctx.shadowBlur = 4 + pull * 8;
  ctx.lineWidth = 1.5 + pull * 1.5;
  ctx.setLineDash([6, 9]);
  ctx.lineDashOffset = -(this.frame * (0.5 + pull * 3)) % 15;
  ctx.arc(posX, posY, this.gravityInfluenceRadius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // 1b. Gravity well shading — the whole field glows while it grips the ship
  if (pull > 0.02) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const wellGrad = ctx.createRadialGradient(
      posX, posY, radius,
      posX, posY, this.gravityInfluenceRadius
    );
    wellGrad.addColorStop(0, cp.halo(0.14 * pull + 0.03));
    wellGrad.addColorStop(0.5, cp.halo(0.06 * pull));
    wellGrad.addColorStop(1, cp.halo(0));
    ctx.fillStyle = wellGrad;
    ctx.beginPath();
    ctx.arc(posX, posY, this.gravityInfluenceRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Ease the reaction back down between physics ticks / after the ship leaves
  this.pullStrength *= 0.9;

  // 2. Thin atmospheric haze hugging the disk — subtle, so the flat inked
  // body still pops against the star field the way the ship sprite does.
  const pulse = 1 + Math.sin(this.frame * 0.05) * 0.04;
  const hazeRadius = radius * 1.3 * pulse;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const hazeGrad = ctx.createRadialGradient(posX, posY, radius * 0.96, posX, posY, hazeRadius);
  hazeGrad.addColorStop(0, cp.halo(0.3));
  hazeGrad.addColorStop(0.5, cp.halo(0.1));
  hazeGrad.addColorStop(1, cp.halo(0));
  ctx.fillStyle = hazeGrad;
  ctx.beginPath();
  ctx.arc(posX, posY, hazeRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 3. Planetary ring for large planets — far half passes behind the body
  const hasRing = radius > 55;
  if (hasRing) {
    drawInkedPlanetRing(ctx, posX, posY, radius, cp, "back");
  }

  // 4. Main body — the procedurally generated, pre-lit surface
  ctx.drawImage(this.texture, posX - radius, posY - radius, radius * 2, radius * 2);

  // 5. Ink hatching across the terminator — the technical-illustration
  // shading used all over the spaceship sprite. The hatch band reaches a bit
  // past the shadow edge into the midtone so the strokes stay readable.
  hatchLune(ctx, posX, posY, radius, -radius * 0.24, -radius * 0.24, radius * 0.96, cp);

  // 6. Cream rim light on the lit edge, mirroring the ship's pale paneling
  ctx.save();
  ctx.beginPath();
  ctx.arc(posX, posY, radius * 0.92, Math.PI * 1.05, Math.PI * 1.55);
  ctx.strokeStyle = cp.cream;
  ctx.globalAlpha = 0.75;
  ctx.lineWidth = Math.max(radius * 0.045, 1.5);
  ctx.lineCap = "round";
  ctx.stroke();
  ctx.restore();

  // 7. Bold ink outline — the same heavy line weight as the ship sprite
  ctx.save();
  ctx.beginPath();
  ctx.arc(posX, posY, radius, 0, Math.PI * 2);
  ctx.strokeStyle = cp.ink;
  ctx.lineWidth = Math.max(radius * 0.07, 2);
  ctx.stroke();
  ctx.restore();

  // 8. Ring near half passes in front of the body
  if (hasRing) {
    drawInkedPlanetRing(ctx, posX, posY, radius, cp, "front");
  }
};

// Diagonal ink hatch strokes clipped to the same crescent used for the
// shadow, echoing the hand-hatched shading on the spaceship's hull.
function hatchLune(ctx, posX, posY, radius, cutOffX, cutOffY, cutRadius, cp) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(posX, posY, radius, 0, Math.PI * 2);
  ctx.clip();
  ctx.beginPath();
  ctx.arc(posX, posY, radius, 0, Math.PI * 2);
  ctx.arc(posX + cutOffX, posY + cutOffY, cutRadius, 0, Math.PI * 2);
  ctx.clip("evenodd");
  // Keep the hatch strokes on the shadowed (lower-right) side only
  ctx.beginPath();
  ctx.arc(posX + radius * 0.9, posY + radius * 0.9, radius * 1.5, 0, Math.PI * 2);
  ctx.clip();

  ctx.strokeStyle = cp.ink;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = Math.max(radius * 0.025, 1);
  ctx.beginPath();
  const step = Math.max(radius * 0.14, 4);
  for (let i = -radius * 2; i <= radius * 2; i += step) {
    ctx.moveTo(posX + i, posY - radius * 1.5);
    ctx.lineTo(posX + i - radius * 3, posY + radius * 1.5);
  }
  ctx.stroke();
  ctx.restore();
}

function drawInkedPlanetRing(ctx, posX, posY, radius, cp, half) {
  // In the squashed ellipse space, the lower half (0..PI) is the near side.
  const isFront = half === "front";
  const start = isFront ? 0 : Math.PI;
  const end = isFront ? Math.PI : Math.PI * 2;
  const ringR = radius * 1.5;
  const ringW = radius * 0.2;

  ctx.save();
  ctx.translate(posX, posY);
  ctx.scale(1, 0.28);

  // Slate metal band — the far half sits in the planet's shade, so it is
  // drawn darker and duller than the near half to give the ring depth.
  ctx.beginPath();
  ctx.strokeStyle = isFront ? cp.metal : cp.dark;
  ctx.lineWidth = ringW;
  ctx.arc(0, 0, ringR, start, end);
  ctx.stroke();

  // Cream highlight stripe along the band, like the ship's pale paneling
  ctx.beginPath();
  ctx.strokeStyle = cp.cream;
  ctx.globalAlpha = isFront ? 0.6 : 0.25;
  ctx.lineWidth = ringW * 0.28;
  ctx.arc(0, 0, ringR + ringW * 0.18, start, end);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Ink edges on both sides of the band
  ctx.strokeStyle = cp.ink;
  ctx.lineWidth = Math.max(radius * 0.03, 1.2);
  ctx.beginPath();
  ctx.arc(0, 0, ringR - ringW / 2, start, end);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, ringR + ringW / 2, start, end);
  ctx.stroke();

  // Thin outer companion ring
  ctx.beginPath();
  ctx.strokeStyle = cp.dark;
  ctx.lineWidth = Math.max(radius * 0.04, 1.5);
  ctx.arc(0, 0, ringR + ringW * 1.6, start, end);
  ctx.stroke();

  ctx.restore();
}

Planet.prototype.collision = function (ship) {
  const diffX = ship.posX - this.posX;
  const diffY = ship.posY - this.posY;
  const distance = Math.sqrt(diffX * diffX + diffY * diffY);

  if (distance <= this.radius) {
    ship.triggerExplosion(ship.posX, ship.posY);
  }
};
