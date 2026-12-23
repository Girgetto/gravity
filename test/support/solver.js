// Searches for a way to fly from the start to the target with W, A and D.
const { loadGame, press } = require("./game");

// [turn left, turn right, thrust]
const MOVES = [
  [false, false, false],
  [true, false, false],
  [false, true, false],
  [false, false, true],
  [true, false, true],
  [false, true, true],
];
const STATE = ["posX", "posY", "dx", "dy", "angle"];

// Keys are held for `hold` frames at a time (the game runs at 30 per second), so
// that a route never depends on frame-perfect input. Returns the keys for each
// frame, or null when no route is found within `timeLimit` frames.
function solve(level, { hold = 9, width = 4000, timeLimit = 999, game = loadGame() } = {}) {
  const config = game.getLevelConfiguration(level, game.ctx);
  const planets = config.planets.map((p) => new game.Planet({ ...p, seed: 1 }));
  const goal = new game.Goal(config.goal);
  const ship = new game.SpaceShip(game.ctx, game.canvas);

  // One frame, in the same order as moveShip() and then drawing in main.js
  function fly(from, keys) {
    ship.reset();
    for (const key of STATE) ship[key] = from[key];
    press(game.map, keys);
    planets.forEach((planet) => ship.collision(planet));
    ship.update();
    const arrived = goal.update(ship);
    planets.forEach((planet) => planet.collision(ship));
    if (arrived) return "arrived";
    if (ship.explosion.active) return "crashed";
    ship.draw(); // bounces the ship off the edges
    return Object.fromEntries(STATE.map((key) => [key, ship[key]]));
  }

  ship.reset();
  let beam = [{ ...Object.fromEntries(STATE.map((key) => [key, ship[key]])), trail: null }];

  for (let time = 0; time + hold <= timeLimit && beam.length; time += hold) {
    const seen = new Map();
    for (const node of beam) {
      for (const move of MOVES) {
        let state = node;
        let frames = 0;
        while (frames < hold && typeof state !== "string") {
          state = fly(state, move);
          frames++;
        }
        if (state === "crashed") continue;
        const trail = { move, frames, previous: node.trail };
        if (state === "arrived") return unwind(trail);

        const turn = Math.PI * 2;
        const heading = ((state.angle % turn) + turn) % turn;
        const id = [
          Math.floor(state.posX / 20),
          Math.floor(state.posY / 20),
          Math.round(state.dx),
          Math.round(state.dy),
          Math.floor(heading * 4),
        ].join();
        if (!seen.has(id)) seen.set(id, { ...state, trail });
      }
    }
    beam = spread([...seen.values()], width);
  }
  return null;
}

// Keeps states from all over the screen, not only those nearest the target
function spread(states, width) {
  const cells = new Map();
  for (const state of states) {
    const id = `${Math.floor(state.posX / 60)},${Math.floor(state.posY / 60)}`;
    if (!cells.has(id)) cells.set(id, []);
    cells.get(id).push(state);
  }
  const kept = [];
  const lists = [...cells.values()];
  for (let i = 0; kept.length < Math.min(width, states.length); i++) {
    for (const list of lists) {
      if (i < list.length && kept.length < width) kept.push(list[i]);
    }
  }
  return kept;
}

function unwind(trail) {
  const keys = [];
  for (let step = trail; step; step = step.previous) {
    for (let i = 0; i < step.frames; i++) keys.unshift(step.move);
  }
  return keys;
}

module.exports = { solve };
