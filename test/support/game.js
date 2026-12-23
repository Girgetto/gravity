// Runs the real game scripts in Node, with everything that draws stubbed out.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..", "..");
const SCRIPTS = ["context", "levels/index", "goal", "game", "planet", "spaceShip", "main"];
const KEYS = { A: 65, D: 68, W: 87 };

// Accepts any property read or call, so that drawing code runs and does nothing
function blank(overrides = {}) {
  return new Proxy(function () {}, {
    get: (_, key) => {
      if (key in overrides) return overrides[key];
      if (key === Symbol.toPrimitive) return () => 0;
      return (overrides[key] = blank());
    },
    set: (_, key, value) => ((overrides[key] = value), true),
    apply: () => blank(),
  });
}

function canvasSize() {
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const [, width, height] = html.match(/<canvas[^>]*width="(\d+)"[^>]*height="(\d+)"/);
  return { width: Number(width), height: Number(height) };
}

function loadGame() {
  const canvas = canvasSize();
  const ctx = blank({ canvas });
  canvas.getContext = () => ctx;

  const page = {};
  const sandbox = vm.createContext({
    document: { getElementById: () => canvas },
    localStorage: { getItem: () => null, setItem: () => {} },
    setInterval: (tick) => (page.tick = tick),
    $: () => ({
      ready: (start) => start(),
      keypress: (handler) => (page.keypress = handler),
    }),
    createShipModel: () => null,
    createTargetModel: () => ({ frame: [], gem: [] }),
    createMeshRenderer: () => ({ canvas: null, radius: 0, render: () => {} }),
    createSpinningPlanet: () => ({ canvas: null, render: () => {} }),
    createExplosion: () => ({ draw: () => {} }),
    StarField: function () {
      return { draw: () => {} };
    },
  });

  // main.js starts the game as soon as it loads, so it is run last, by start()
  const run = (name) => {
    const file = path.join(ROOT, "js", `${name}.js`);
    vm.runInContext(fs.readFileSync(file, "utf8"), sandbox, { filename: file });
  };
  SCRIPTS.filter((name) => name !== "main").forEach(run);
  const api = vm.runInContext(
    "({ SpaceShip, Planet, Goal, Game, levelDefinitions, getLevelConfiguration, map, TOTAL_PLAYABLE_LEVELS })",
    sandbox
  );

  return { ...api, canvas, ctx, page, start: () => run("main") };
}

function press(map, [a, d, w]) {
  map[KEYS.A] = a;
  map[KEYS.D] = d;
  map[KEYS.W] = w;
}

// Plays the keys, one entry per frame, through the game's own loop. Returns true
// if the game then moves on to the next level.
function replay(level, keys) {
  const game = loadGame();
  const definition = game.levelDefinitions[level];
  // A new game always starts at level 0, so put the level under test there
  game.levelDefinitions[0] = definition;

  let cleared = false;
  const { setLevel } = game.Game.prototype;
  game.Game.prototype.setLevel = function () {
    if (this.level === 1) cleared = true;
    return setLevel.call(this);
  };

  game.start();
  game.page.keypress({ which: 13 });
  for (const frame of keys) {
    press(game.map, frame);
    game.page.tick();
  }
  // Sit through the "level clear" pause
  press(game.map, [false, false, false]);
  for (let i = 0; i < 100 && !cleared; i++) game.page.tick();
  return cleared;
}

module.exports = { loadGame, press, replay };
