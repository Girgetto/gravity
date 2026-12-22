/**
 * @param  {number} posX - position x of goal
 * @param  {number} posY - position y of goal
 */
function Goal({ posX, posY }) {
  this.posX = posX;
  this.posY = posY;
  this.width = 100;
  this.height = 100;
  this.collision = false;
  this.reached = false;
  this.opacity = 1;
  this.fadeDuration = 40;
  this.model = createTargetModel();
  this.mesh = createMeshRenderer(60);
  this.frame = 0;

  // Celebration state
  this.particles = [];
  this.celebrating = false;
  this.celebrationFrame = 0;
  this.celebrationDuration = 55;
}

Goal.prototype.draw = function (ctx) {
  this.frame++;
  if (this.reached) {
    this.opacity = Math.max(0, this.opacity - 1 / this.fadeDuration);
  }

  const cx = this.posX + this.width / 2;
  const cy = this.posY + this.height / 2;

  // Everything but the celebration burst fades out once the target is reached
  ctx.save();
  ctx.globalAlpha = this.opacity;

  // Pulsing attraction rings
  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  for (let i = 0; i < 3; i++) {
    const phase = ((this.frame * 0.04) + i / 3) % 1;
    const radius = 55 + phase * 65;
    const alpha = (1 - phase) * 0.38;
    ctx.beginPath();
    ctx.strokeStyle = `rgba(0, 255, 140, ${alpha})`;
    ctx.lineWidth = 2.5;
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Background glow behind goal
  const glow = 0.18 + 0.14 * Math.sin(this.frame * 0.08);
  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, 75);
  grad.addColorStop(0, `rgba(0, 255, 100, ${glow})`);
  grad.addColorStop(1, "rgba(0, 255, 100, 0)");
  ctx.beginPath();
  ctx.fillStyle = grad;
  ctx.arc(cx, cy, 75, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  this.drawModel(ctx, cx, cy);

  // Bracketed neon TARGET label
  ctx.save();
  const labelText = "[ TARGET ]";
  ctx.font = "20px invasion";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.shadowColor = "#00ff88";
  ctx.shadowBlur = 12;
  ctx.fillStyle = "#00ff88";
  ctx.fillText(labelText, cx, this.posY - 14);
  ctx.fillText(labelText, cx, this.posY - 14);
  ctx.shadowBlur = 4;
  ctx.fillStyle = "#fff";
  ctx.fillText(labelText, cx, this.posY - 14);
  ctx.restore();

  ctx.restore();

  // Celebration burst
  if (this.celebrating) {
    this.drawCelebration(ctx);
  }
};

// The corner frame sways to show its depth while the gem inside it spins
Goal.prototype.drawModel = function (ctx, x, y) {
  const { canvas, radius, render } = this.mesh;
  const { frame: corners, gem } = this.model;
  const turn = this.frame * 0.04;
  const sway = Math.sin(turn) * 0.7;
  const nod = Math.cos(turn * 0.7) * 0.35;
  const spinFrame = (point) => rotateX(rotateY(point, sway), nod);
  const spinGem = (point) => rotateX(rotateY(point, turn * 1.6), 0.35);

  render(
    corners.concat(gem),
    (point) => (point.isGem ? spinGem(point) : spinFrame(point))
  );
  ctx.drawImage(canvas, x - radius, y - radius, radius * 2, radius * 2);
};

Goal.prototype.triggerCelebration = function () {
  if (this.celebrating) return;
  this.reached = true;
  this.celebrating = true;
  this.celebrationFrame = 0;
  this.particles = [];

  const cx = this.posX + this.width / 2;
  const cy = this.posY + this.height / 2;
  const colors = ["#00ff88", "#ffff44", "#00ccff", "#ff88ff", "#ffffff", "#ff7722"];

  for (let i = 0; i < 75; i++) {
    const angle = (Math.PI * 2 * i) / 75 + Math.random() * 0.25;
    const speed = 1.8 + Math.random() * 6.5;
    this.particles.push({
      x: cx + (Math.random() - 0.5) * 20,
      y: cy + (Math.random() - 0.5) * 20,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      r: 2 + Math.random() * 4,
      color: colors[Math.floor(Math.random() * colors.length)],
    });
  }
};

Goal.prototype.drawCelebration = function (ctx) {
  this.celebrationFrame++;
  const progress = this.celebrationFrame / this.celebrationDuration;

  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  this.particles.forEach((p) => {
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.1;
    p.vx *= 0.985;

    const alpha = Math.max(0, 1 - progress * 1.15);
    if (alpha <= 0) return;

    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.fillStyle = p.color;
    ctx.arc(p.x, p.y, Math.max(p.r * (1 - progress * 0.5), 0.5), 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.globalAlpha = 1;
  ctx.restore();

  if (this.celebrationFrame >= this.celebrationDuration) {
    this.celebrating = false;
    this.particles = [];
  }
};

Goal.prototype.update = function (ship) {
  const checkCollisionWithShip = () =>
    this.posX <= ship.posX &&
    ship.posX <= this.posX + this.width &&
    this.posY <= ship.posY &&
    ship.posY <= this.posY + this.height;

  this.collision = checkCollisionWithShip();

  return this.collision;
};
