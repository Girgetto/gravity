const G_CONSTANT = 0.0000012;
const map = {};
const A_KEY = 65;
const D_KEY = 68;
const W_KEY = 87;
const spaceShipColor = "#FFF";
// Camera tilt that shows the sides of the ship, and how far it rolls in a turn
const SHIP_TILT = 0.45;
const SHIP_MAX_BANK = 0.7;
// Size on screen relative to the model
const SHIP_SCALE = 0.5;
// Hitting the edge of the screen: share of the speed into the edge that comes
// back (restitution), and how hard the edge drags on the speed along it (friction)
const EDGE_RESTITUTION = 0.15;
const EDGE_FRICTION = 0.3;

function SpaceShip(ctx, canvas) {
  this.canvas = canvas;
  this.ctx = ctx;
  this.posX = 50;
  this.posY = this.canvas.height / 2;
  this.v = [
    [-5, -10],
    [-5, 0],
    [10, -5],
  ];
  this.angle = 0;
  this.dx = 0;
  this.dy = 0;
  this.dAngle = 0;
  //this.audio = new Audio("audio/rocket.mp3");
  this.tutorial = true;
  this.throttle = false;
  this.isTurningRight = false;
  this.isTurningLeft = false;
  this.maxSpeed = 10;
  this.speed = Math.sqrt(this.dx * this.dx + this.dy * this.dy);
  // Parameters to control the strength and reach of planetary gravity.
  this.maxGravityForce = 1.2;
  this.gravityInfluenceRadius = 420;
  this.model = createShipModel();
  this.mesh = createMeshRenderer(60 * SHIP_SCALE);
  this.bank = 0;
  this.explosion = {
    active: false,
    frame: 0,
    duration: 30,
    blast: null,
    posX: 0,
    posY: 0,
  };

  // Proximity state
  this.dangerLevel = 0;
  // How hot the hull is: follows dangerLevel, so the fire catches and dies down
  this.heat = 0;
  this.fireFrame = 0;

  // Net gravity acting on the ship this frame (shakes it when strong)
  this.gravity = { x: 0, y: 0, strength: 0 };
}

SpaceShip.prototype.resetGravity = function () {
  this.gravity.x = 0;
  this.gravity.y = 0;
  this.gravity.strength = 0;
};

SpaceShip.prototype.collision = function (planet) {
  if (this.explosion.active) {
    return;
  }

  let diffX = planet.posX - this.posX;
  let diffY = planet.posY - this.posY;
  let distance = Math.sqrt(diffX * diffX + diffY * diffY);
  let angle = Math.atan2(diffY, diffX);

  const influenceRadius =
    planet.gravityInfluenceRadius || this.gravityInfluenceRadius;

  if (distance < planet.radius) {
    this.dx = 0;
    this.dy = 0;
  } else if (distance <= influenceRadius) {
    const force = this.gravityFormula(planet, distance, influenceRadius);
    const forceX = force * Math.cos(angle);
    const forceY = force * Math.sin(angle);
    this.dx += forceX;
    this.dy += forceY;

    // Accumulate the net pull so the ship can visualize what it feels.
    this.gravity.x += forceX;
    this.gravity.y += forceY;
    this.gravity.strength = Math.sqrt(
      this.gravity.x * this.gravity.x + this.gravity.y * this.gravity.y
    );

    planet.pullStrength = Math.max(
      planet.pullStrength || 0,
      Math.min(force / this.maxGravityForce, 1)
    );
  }

  // Danger proximity: within 2x the planet radius
  const dangerZone = planet.radius * 2.5;
  if (distance > planet.radius && distance < dangerZone) {
    const t = 1 - (distance - planet.radius) / (dangerZone - planet.radius);
    this.dangerLevel = Math.max(this.dangerLevel, t);
  }
};

SpaceShip.prototype.gravityFormula = function (planet, distance, influenceRadius) {
  const safeDistance = Math.max(distance, 1);
  const effectiveInfluenceRadius = influenceRadius || this.gravityInfluenceRadius;

  // Softened inverse-square law: full Newtonian pull at mid range, with a
  // softening length near the surface so the force stays finite and playable.
  const softening = planet.radius * 0.6;
  const gravityForce =
    (G_CONSTANT * planet.mass) /
    (safeDistance * safeDistance + softening * softening);

  // Only fade the force in the outer 30% of the influence radius (smoothstep)
  // instead of linearly damping it everywhere — the pull stays strong and
  // noticeable across the whole well, then eases out at the edge.
  const t = Math.min(safeDistance / effectiveInfluenceRadius, 1);
  let edgeFade = 1;
  if (t > 0.7) {
    const s = (t - 0.7) / 0.3;
    edgeFade = 1 - s * s * (3 - 2 * s);
  }

  return Math.min(this.maxGravityForce, gravityForce * edgeFade);
};

SpaceShip.prototype.update = function () {
  if (this.explosion.active) {
    this.explosion.frame++;

    if (this.explosion.frame >= this.explosion.duration) {
      this.reset();
    }

    return;
  }

  // Velocity is integrated into position exactly once per frame, in move().
  this.angle += this.dAngle;
  this.move();
};

SpaceShip.prototype.draw = function () {
  if (this.explosion.active) {
    return;
  }

  // Subtle rumble when the pull is strong — the ship physically feels it
  const pullRatio = Math.min(this.gravity.strength / this.maxGravityForce, 1);
  const shake = pullRatio > 0.35 ? (pullRatio - 0.35) * 4 : 0;
  const shakeX = (Math.random() - 0.5) * 2 * shake;
  const shakeY = (Math.random() - 0.5) * 2 * shake;

  // Entering an atmosphere sets the air around the ship on fire
  this.heat += (Math.min(this.dangerLevel, 1) - this.heat) * 0.25;
  this.fireFrame++;
  const burning = this.heat > 0.02;
  if (burning) {
    this.drawEntryFire(this.posX + shakeX, this.posY + shakeY);
  }

  this.ctx.save();
  this.ctx.translate(this.posX + shakeX, this.posY + shakeY);
  this.ctx.rotate(this.angle);
  this.ctx.scale(SHIP_SCALE, SHIP_SCALE);

  if (this.throttle) {
    this.drawThrusterBurst();
  }

  this.ctx.restore();

  this.drawModel(this.posX + shakeX, this.posY + shakeY);

  if (burning) {
    this.drawBowShock(this.posX + shakeX, this.posY + shakeY);
  }
};

// The direction the air rushes past from: where the ship is heading, or where
// it is being pulled when it barely moves
SpaceShip.prototype.headingIntoAir = function () {
  if (Math.hypot(this.dx, this.dy) > 0.5) {
    return Math.atan2(this.dy, this.dx);
  }
  return Math.atan2(this.gravity.y, this.gravity.x);
};

// A halo of flames all around the ship, blown back into a tail. Three layers,
// from a wide red one to a small yellow-white core, grow with the heat.
SpaceShip.prototype.drawEntryFire = function (x, y) {
  const { ctx, heat, fireFrame } = this;
  const layers = [
    { size: 1, tail: 1, color: "255, 60, 20", alpha: 0.55 },
    { size: 0.8, tail: 0.75, color: "255, 140, 30", alpha: 0.65 },
    { size: 0.6, tail: 0.45, color: "255, 230, 150", alpha: 0.6 },
  ];
  const radius = 14 + heat * 8;
  const points = 36;

  ctx.save();
  ctx.translate(x, y);
  // +x is now where the ship is going, so the tail is blown towards -x
  ctx.rotate(this.headingIntoAir());
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = Math.min(heat * 1.6, 1);

  layers.forEach(({ size, tail, color, alpha }, layer) => {
    const reach = radius * size;
    const trail = reach * (1 + heat * 2.2 * tail);
    const gradient = ctx.createRadialGradient(0, 0, reach * 0.3, -reach * 0.4, 0, trail * 1.25);
    gradient.addColorStop(0, `rgba(${color}, ${alpha})`);
    gradient.addColorStop(0.45, `rgba(${color}, ${alpha * 0.6})`);
    gradient.addColorStop(1, `rgba(${color}, 0)`);
    ctx.fillStyle = gradient;

    ctx.beginPath();
    for (let i = 0; i <= points; i++) {
      const angle = ((i % points) / points) * Math.PI * 2;
      const back = Math.max(-Math.cos(angle), 0);
      // Every other point is a tongue of flame, each flickering on its own
      const wave = Math.sin(fireFrame * 0.9 + (i % points) * 2.4 + layer * 1.7);
      const tongue = i % 2 ? 1 + (0.18 + back * 0.3) * (1 + wave) : 0.9;
      const px = Math.cos(angle) * reach * tongue * (1 + back * back * (trail / reach - 1));
      const py = Math.sin(angle) * reach * tongue;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.fill();
  });

  // Embers torn off the hull, drifting down the tail
  ctx.fillStyle = "#ffb347";
  for (let i = 0; i < 9; i++) {
    const age = (fireFrame * 0.07 + i * 0.37) % 1;
    const px = -radius * (0.8 + age * (1.5 + heat * 2.5));
    const py = Math.sin(i * 12.9) * radius * (0.4 + age * 0.7);
    ctx.globalAlpha = heat * (1 - age);
    ctx.fillRect(px, py, 2, 2);
  }

  ctx.restore();
};

// The white hot front where the ship hits the air, drawn over the hull
SpaceShip.prototype.drawBowShock = function (x, y) {
  const { ctx, heat, fireFrame } = this;
  const radius = 11 + heat * 5 + Math.sin(fireFrame * 1.3) * 0.8;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(this.headingIntoAir());
  ctx.globalCompositeOperation = "lighter";
  ctx.lineCap = "round";
  [
    { width: 6, color: "255, 110, 30", alpha: 0.5 },
    { width: 2, color: "255, 240, 190", alpha: 0.9 },
  ].forEach(({ width, color, alpha }) => {
    ctx.beginPath();
    ctx.strokeStyle = `rgba(${color}, ${alpha * heat})`;
    ctx.lineWidth = width * (0.5 + heat * 0.5);
    ctx.arc(0, 0, radius, -1.1, 1.1);
    ctx.stroke();
  });
  ctx.restore();
};

// Rolled into the turn, pointed along its heading, then seen slightly from below
SpaceShip.prototype.drawModel = function (x, y) {
  const { canvas, radius, render } = this.mesh;
  render(this.model, (point) =>
    rotateX(rotateZ(rotateX(point, this.bank), this.angle), SHIP_TILT).map(
      (v) => v * SHIP_SCALE
    )
  );
  this.ctx.drawImage(canvas, x - radius, y - radius, radius * 2, radius * 2);
};

// Drawn apart from the ship, so that the blast can go in front of the planets
SpaceShip.prototype.drawExplosion = function () {
  const { active, blast, posX, posY, frame, duration } = this.explosion;
  if (active) {
    blast.draw(this.ctx, posX, posY, frame / duration);
  }
};

SpaceShip.prototype.triggerExplosion = function (posX, posY) {
  if (this.explosion.active) {
    return;
  }

  this.explosion.active = true;
  this.explosion.frame = 0;
  this.explosion.posX = posX;
  this.explosion.posY = posY;
  this.explosion.blast = createExplosion(this.model);
  this.dx = 0;
  this.dy = 0;
  this.dAngle = 0;
  this.throttle = false;
};

SpaceShip.prototype.reset = function () {
  this.posX = 50;
  this.posY = this.canvas.height / 2;
  this.angle = 0;
  this.bank = 0;
  this.speed = 0;
  this.dx = 0;
  this.dy = 0;
  this.dAngle = 0;
  this.throttle = false;
  this.explosion.active = false;
  this.explosion.frame = 0;
  this.explosion.posX = this.posX;
  this.explosion.posY = this.posY;
  this.dangerLevel = 0;
  this.heat = 0;
  this.resetGravity();
};

SpaceShip.prototype.drawThrusterBurst = function () {
  const baseRadius = 6;
  const flicker = Math.random() * 6;
  const burstRadius = baseRadius + flicker;
  const burstOffset = -40;

  this.ctx.save();
  this.ctx.globalCompositeOperation = "lighter";

  const gradient = this.ctx.createRadialGradient(
    burstOffset,
    0,
    baseRadius * 0.3,
    burstOffset,
    0,
    burstRadius * 1.4
  );

  gradient.addColorStop(0, "rgba(255, 255, 255, 0.95)");
  gradient.addColorStop(0.45, "rgba(255, 255, 255, 0.7)");
  gradient.addColorStop(1, "rgba(255, 255, 255, 0)");

  this.ctx.beginPath();
  this.ctx.fillStyle = gradient;
  this.ctx.arc(burstOffset, 0, burstRadius * 1.2, 0, Math.PI * 2);
  this.ctx.fill();

  this.ctx.beginPath();
  this.ctx.fillStyle = "rgba(255, 255, 255, 0.35)";
  this.ctx.ellipse(
    burstOffset - burstRadius * 0.4,
    0,
    burstRadius * 1.6,
    burstRadius * 0.9,
    0,
    0,
    Math.PI * 2
  );
  this.ctx.fill();

  this.ctx.restore();
};

SpaceShip.prototype.setListeners = function () {
  onkeydown = onkeyup = function (e) {
    this.tutorial = false;
    e = e || event;
    map[e.keyCode] = e.type == "keydown";
  };
};

SpaceShip.prototype.move = function () {
  if (this.explosion.active) {
    this.dx = 0;
    this.dy = 0;
    return;
  }

  var acceleration = 0.4; // Thrust applied along the ship's heading
  // Space has (almost) no drag: coasting keeps momentum so gravity visibly
  // bends the flight path and slingshots around planets are possible.
  var deceleration = 0.99;
  var angleChange = 0.1; // Factor for how quickly the ship turns

  // Handling the forward thrust
  if (map[W_KEY]) {
    this.tutorial = false;
    this.throttle = true;
  } else {
    this.throttle = false;
  }

  // Handling the rotation left
  if (map[A_KEY]) {
    this.angle -= angleChange;
  }

  // Handling the rotation right
  if (map[D_KEY]) {
    this.angle += angleChange;
  }

  // Ease into the roll while turning and level out again afterwards
  const turn = (map[D_KEY] ? 1 : 0) - (map[A_KEY] ? 1 : 0);
  this.bank += (turn * SHIP_MAX_BANK - this.bank) * 0.2;

  // Apply acceleration if throttle is on
  if (this.throttle) {
    this.dx += Math.cos(this.angle) * acceleration;
    this.dy += Math.sin(this.angle) * acceleration;
  } else {
    // Apply deceleration if throttle is off
    this.dx *= deceleration;
    this.dy *= deceleration;
  }

  // Clamp the speed to the maximum speed
  var currentSpeed = Math.sqrt(this.dx * this.dx + this.dy * this.dy);
  if (currentSpeed > this.maxSpeed) {
    this.dx = (this.dx / currentSpeed) * this.maxSpeed;
    this.dy = (this.dy / currentSpeed) * this.maxSpeed;
  }

  // Update the position (single integration step per frame)
  this.posX += this.dx;
  this.posY += this.dy;

  this.bounceOffEdges();
};

// An inelastic collision with the edges of the screen: most of the speed into
// the edge is lost, and friction takes some of the speed along it
SpaceShip.prototype.bounceOffEdges = function () {
  const { width, height } = this.canvas;

  if (this.posX < 0 || this.posX > width) {
    this.posX = Math.min(Math.max(this.posX, 0), width);
    [this.dx, this.dy] = collide(this.dx, this.dy);
  }

  if (this.posY < 0 || this.posY > height) {
    this.posY = Math.min(Math.max(this.posY, 0), height);
    [this.dy, this.dx] = collide(this.dy, this.dx);
  }
};

// Velocity after a hit, split into the part into the edge and the part along it.
// The harder the hit, the more friction takes, but it never reverses the slide.
function collide(into, along) {
  const drag = EDGE_FRICTION * (1 + EDGE_RESTITUTION) * Math.abs(into);
  const slide = Math.sign(along) * Math.max(Math.abs(along) - drag, 0);
  return [-into * EDGE_RESTITUTION, slide];
}
