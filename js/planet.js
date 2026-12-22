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
  this.body = createSpinningPlanet({
    radius: this.radius,
    type: this.colorProfile.type,
    seed: this.seed,
    hue: this.colorProfile.hue,
    sat: this.colorProfile.sat,
  });
  // Full turns per frame. Big worlds turn more slowly, either way round.
  this.spinSpeed = (Math.random() < 0.5 ? -1 : 1) / (240 + this.radius * 3);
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
  // all muted to sit alongside the ship's navy/slate military palette.
  let type, hue, sat;
  if (clampedRatio < 0.85) {
    type = "gas"; hue = 211; sat = 26;
  } else if (clampedRatio < 1.5) {
    type = "terra"; hue = 194; sat = 18;
  } else {
    type = "rock"; hue = 24; sat = 36;
  }

  return {
    type,
    hue,
    sat,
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

  // 2. The planet itself: a sphere turning on its tilted axis
  this.body.render(this.frame * this.spinSpeed);
  ctx.drawImage(this.body.canvas, posX - radius, posY - radius, radius * 2, radius * 2);
};

Planet.prototype.collision = function (ship) {
  const diffX = ship.posX - this.posX;
  const diffY = ship.posY - this.posY;
  const distance = Math.sqrt(diffX * diffX + diffY * diffY);

  if (distance <= this.radius) {
    ship.triggerExplosion(ship.posX, ship.posY);
  }
};
