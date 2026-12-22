/**
 * Bent space: each planet acts as a gravitational lens on the stars behind it.
 * Their light is pushed out around the planet and smeared into arcs.
 */
const LENS_SPREAD = 0.13; // share of a planet's reach added to its lens ring
const LENS_MAX_STRETCH = 9;

// Where a star behind these planets appears, and how it is smeared: `stretch`
// is its length along a circle around `planet`, the lens that bends it most.
function warpStar(x, y, planets) {
  const seen = { x, y, stretch: 1, planet: null };

  for (const planet of planets) {
    const reach = planet.gravityInfluenceRadius;
    const diffX = x - planet.posX;
    const diffY = y - planet.posY;
    const distance = Math.max(Math.hypot(diffX, diffY), 1);
    if (distance >= reach) continue;

    // Point lens, faded out so that it ends exactly where the pull does
    const ring = planet.radius + reach * LENS_SPREAD;
    const lensed = (distance + Math.hypot(distance, 2 * ring)) / 2;
    const fade = (1 - distance / reach) * (1 - distance / reach);
    const push = (lensed - distance) * fade;
    seen.x += (diffX / distance) * push;
    seen.y += (diffY / distance) * push;

    const stretch = Math.min(1 + push / distance, LENS_MAX_STRETCH);
    if (stretch > seen.stretch) {
      seen.stretch = stretch;
      seen.planet = planet;
    }
  }

  return seen;
}
