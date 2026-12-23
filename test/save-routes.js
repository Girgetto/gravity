// Searches again for the levels whose saved route no longer clears them
const { loadGame, replay } = require("./support/game");
const { solve } = require("./support/solver");
const { encode, decode, load, save } = require("./support/routes");

const saved = load();
const routes = {};

for (let level = 1; level <= loadGame().TOTAL_PLAYABLE_LEVELS; level++) {
  if (saved[level] && replay(level, decode(saved[level]))) {
    routes[level] = saved[level];
    continue;
  }
  const keys = solve(level);
  if (keys && replay(level, keys)) {
    routes[level] = encode(keys);
    console.log(`level ${level}: saved a new route`);
  } else {
    console.log(`level ${level}: no route found`);
    process.exitCode = 1;
  }
}

save(routes);
