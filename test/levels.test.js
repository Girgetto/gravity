const { test } = require("node:test");
const assert = require("node:assert");
const { loadGame, replay } = require("./support/game");
const { solve } = require("./support/solver");

const { TOTAL_PLAYABLE_LEVELS } = loadGame();

test("the game has levels to test", () => {
  assert.ok(TOTAL_PLAYABLE_LEVELS > 0);
});

for (let level = 1; level <= TOTAL_PLAYABLE_LEVELS; level++) {
  test(`level ${level} can be finished`, (t) => {
    const keys = solve(level);
    assert.ok(keys, `no route to the target was found on level ${level}`);
    assert.ok(replay(level, keys), "the route does not clear the level in the game loop");
    t.diagnostic(`route takes ${(keys.length / 30).toFixed(1)} seconds`);
  });
}

test("doing nothing does not finish a level", () => {
  const idle = Array(300).fill([false, false, false]);
  assert.strictEqual(replay(1, idle), false);
});

test("a level blocked by a huge planet is reported as unsolvable", () => {
  const game = loadGame();
  const level = game.levelDefinitions.push(() => ({
    goal: { posX: 1200, posY: 350 },
    planets: [{ posX: 750, posY: 400, radius: 400, density: 1e7 }],
  }));
  assert.strictEqual(solve(level - 1, { game }), null);
});
