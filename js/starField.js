/**
 * Procedural 3D sky: stars scattered through a volume and projected with
 * perspective, so the near ones are bigger, brighter and drift faster than the
 * far ones, plus the occasional shooting star.
 */
const STAR_NEAR = 1; // depth of the closest star, drawn at full size
const STAR_FAR = 5;
const STAR_DRIFT = 0.6; // pixels per frame for a star at depth STAR_NEAR
const STAR_SPRITE_SIZE = 64;
// Faint far stars, dense enough to show how space is bent around planets
const DUST_COUNT = 2800;
const DUST_DRIFT = 0.25;
// Star temperatures: blue, white, warm yellow, orange
const STAR_COLORS = ["170, 200, 255", "255, 255, 255", "255, 236, 190", "255, 200, 160"];

// A round star with a hot core and soft halo, optionally with four thin rays
function createStarSprite(color, flare) {
  const canvas = document.createElement("canvas");
  canvas.width = STAR_SPRITE_SIZE;
  canvas.height = STAR_SPRITE_SIZE;
  const ctx = canvas.getContext("2d");
  const half = STAR_SPRITE_SIZE / 2;

  const glow = ctx.createRadialGradient(half, half, 0, half, half, half);
  glow.addColorStop(0, "rgba(255, 255, 255, 1)");
  glow.addColorStop(0.16, `rgba(${color}, 1)`);
  glow.addColorStop(0.3, `rgba(${color}, 0.28)`);
  glow.addColorStop(1, `rgba(${color}, 0)`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, STAR_SPRITE_SIZE, STAR_SPRITE_SIZE);

  if (flare) {
    const ray = ctx.createRadialGradient(half, half, 0, half, half, half);
    ray.addColorStop(0, `rgba(${color}, 0.9)`);
    ray.addColorStop(1, `rgba(${color}, 0)`);
    ctx.fillStyle = ray;
    ctx.fillRect(0, half - 1, STAR_SPRITE_SIZE, 2);
    ctx.fillRect(half - 1, 0, 2, STAR_SPRITE_SIZE);
  }

  return canvas;
}

function StarField(ctx, canvas, options = {}) {
  this.ctx = ctx;
  this.canvas = canvas;
  this.starCount = options.starCount || 320;
  this.sprites = STAR_COLORS.map((color) => createStarSprite(color, false));
  this.flareSprites = STAR_COLORS.map((color) => createStarSprite(color, true));
  this.stars = this.generateStars();
  this.dust = this.generateDust();
  this.shootingStars = [];
  this.framesToShootingStar = this.randomBetween(30, 90);
}

StarField.prototype.randomBetween = function (min, max) {
  return Math.random() * (max - min) + min;
};

StarField.prototype.generateStars = function () {
  const stars = [];

  for (let i = 0; i < this.starCount; i++) {
    // Cube root spreads stars evenly through the volume: many far, few near
    const z = Math.max(STAR_NEAR, STAR_FAR * Math.cbrt(Math.random()));
    stars.push({
      // World position. The span grows with depth to fill the whole screen.
      x: this.randomBetween(-0.5, 0.5) * this.canvas.width * z,
      y: this.randomBetween(-0.5, 0.5) * this.canvas.height * z,
      z,
      size: this.randomBetween(0.6, 1.4),
      color: Math.floor(Math.random() * STAR_COLORS.length),
      flare: z < 2.2 && Math.random() < 0.25,
      phase: this.randomBetween(0, Math.PI * 2),
      twinkleSpeed: this.randomBetween(0.03, 0.1),
    });
  }

  return stars;
};

StarField.prototype.generateDust = function () {
  return Array.from({ length: DUST_COUNT }, () => ({
    x: this.randomBetween(0, this.canvas.width),
    y: this.randomBetween(0, this.canvas.height),
    size: this.randomBetween(0.8, 1.9),
    alpha: this.randomBetween(0.2, 0.6),
    color: Math.floor(Math.random() * STAR_COLORS.length),
  }));
};

// Lensed dust is drawn as an arc around its planet, brighter while it pulls
StarField.prototype.drawDust = function (planets) {
  const ctx = this.ctx;
  ctx.lineCap = "round";

  for (const star of this.dust) {
    star.x -= DUST_DRIFT;
    if (star.x < 0) star.x += this.canvas.width;

    const { x, y, stretch, planet } = warpStar(star.x, star.y, planets);
    const color = `rgb(${STAR_COLORS[star.color]})`;
    const bent = Math.min((stretch - 1) / 2, 1);
    const pull = planet ? Math.min(planet.pullStrength || 0, 1) : 0;
    ctx.globalAlpha = Math.min(star.alpha * (1 + bent * 0.5 + pull), 1);

    if (stretch < 1.15) {
      ctx.fillStyle = color;
      ctx.fillRect(x - star.size / 2, y - star.size / 2, star.size, star.size);
      continue;
    }

    const radius = Math.hypot(x - planet.posX, y - planet.posY);
    const angle = Math.atan2(y - planet.posY, x - planet.posX);
    const half = (star.size * stretch) / radius;
    ctx.strokeStyle = color;
    ctx.lineWidth = star.size;
    ctx.beginPath();
    ctx.arc(planet.posX, planet.posY, radius, angle - half, angle + half);
    ctx.stroke();
  }
};

StarField.prototype.drawStar = function (star, planets) {
  const { width, height } = this.canvas;

  // Slide sideways through the world and wrap around. Perspective divides the
  // movement by depth, which gives the parallax.
  const span = width * star.z;
  star.x -= STAR_DRIFT;
  if (star.x < -span / 2) star.x += span;
  star.phase += star.twinkleSpeed;

  const { x: screenX, y: screenY, stretch, planet } = warpStar(
    width / 2 + star.x / star.z,
    height / 2 + star.y / star.z,
    planets
  );
  const nearness = (STAR_FAR - star.z) / (STAR_FAR - STAR_NEAR);
  const size = (4 + nearness * nearness * 14) * star.size * (star.flare ? 1.8 : 1);
  const sprite = (star.flare ? this.flareSprites : this.sprites)[star.color];

  this.ctx.globalAlpha = (0.35 + nearness * 0.55) * (0.8 + Math.sin(star.phase) * 0.2);
  // Smeared along the circle around the lensing planet
  this.ctx.save();
  this.ctx.translate(screenX, screenY);
  if (planet) {
    this.ctx.rotate(Math.atan2(screenY - planet.posY, screenX - planet.posX) + Math.PI / 2);
    this.ctx.scale(Math.min(stretch, 4), 1);
  }
  this.ctx.drawImage(sprite, -size / 2, -size / 2, size, size);
  this.ctx.restore();
};

// A meteor crossing the upper part of the sky, heading down and to one side
StarField.prototype.spawnShootingStar = function () {
  const { width, height } = this.canvas;
  const direction = Math.random() < 0.5 ? -1 : 1;
  const z = this.randomBetween(1, 2.5);
  const speed = this.randomBetween(22, 34);
  const angle = this.randomBetween(0.2, 0.7);
  const life = Math.round(this.randomBetween(24, 40));

  this.shootingStars.push({
    x: (this.randomBetween(0.15, 0.85) - 0.5) * width * z,
    y: (this.randomBetween(0, 0.5) - 0.5) * height * z,
    z,
    vx: direction * Math.cos(angle) * speed * z,
    vy: Math.sin(angle) * speed * z,
    vz: this.randomBetween(-0.012, 0.012),
    color: Math.floor(Math.random() * STAR_COLORS.length),
    age: 0,
    life,
  });
};

StarField.prototype.project = function (x, y, z) {
  return [this.canvas.width / 2 + x / z, this.canvas.height / 2 + y / z];
};

StarField.prototype.drawShootingStar = function (meteor) {
  meteor.age++;
  meteor.x += meteor.vx;
  meteor.y += meteor.vy;
  meteor.z += meteor.vz;

  // The tail grows out of the starting point, then follows the head
  const tail = Math.min(meteor.age, 8);
  const [headX, headY] = this.project(meteor.x, meteor.y, meteor.z);
  const [tailX, tailY] = this.project(
    meteor.x - meteor.vx * tail,
    meteor.y - meteor.vy * tail,
    meteor.z - meteor.vz * tail
  );
  const length = Math.hypot(headX - tailX, headY - tailY);
  if (length < 1) return;

  const color = STAR_COLORS[meteor.color];
  const halfWidth = 2.4 / meteor.z + 0.6;
  const sideX = (-(headY - tailY) / length) * halfWidth;
  const sideY = ((headX - tailX) / length) * halfWidth;
  const gradient = this.ctx.createLinearGradient(tailX, tailY, headX, headY);
  gradient.addColorStop(0, `rgba(${color}, 0)`);
  gradient.addColorStop(1, `rgba(${color}, 0.9)`);

  // Fade in quickly, burn out slowly
  this.ctx.globalAlpha = Math.min(1, meteor.age / 4, (meteor.life - meteor.age) / 12);
  this.ctx.fillStyle = gradient;
  this.ctx.beginPath();
  this.ctx.moveTo(tailX, tailY);
  this.ctx.lineTo(headX + sideX, headY + sideY);
  this.ctx.lineTo(headX - sideX, headY - sideY);
  this.ctx.fill();

  const size = halfWidth * 9;
  this.ctx.drawImage(this.sprites[meteor.color], headX - size / 2, headY - size / 2, size, size);
};

// Stars bend around any planets given, shooting stars pass in front of them
StarField.prototype.draw = function (planets = []) {
  this.ctx.save();
  this.ctx.fillStyle = "#000";
  this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

  this.drawDust(planets);
  this.stars.forEach((star) => this.drawStar(star, planets));

  if (--this.framesToShootingStar <= 0) {
    this.spawnShootingStar();
    this.framesToShootingStar = this.randomBetween(60, 150); // 2 to 5 seconds
  }
  this.shootingStars = this.shootingStars.filter((meteor) => meteor.age < meteor.life);
  this.shootingStars.forEach((meteor) => this.drawShootingStar(meteor));

  this.ctx.restore();
};
