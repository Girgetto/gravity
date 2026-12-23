// Winning routes saved from earlier searches, one per level. Each is a list of
// "keys:frames" steps: the keys held (W, A, D, or - for none) and for how long.
const fs = require("node:fs");
const path = require("node:path");

const FILE = path.join(__dirname, "..", "routes.json");

function encode(frames) {
  const steps = [];
  for (const [a, d, w] of frames) {
    const keys = `${a ? "A" : ""}${d ? "D" : ""}${w ? "W" : ""}` || "-";
    const last = steps[steps.length - 1];
    if (last && last.keys === keys) last.frames++;
    else steps.push({ keys, frames: 1 });
  }
  return steps.map((step) => `${step.keys}:${step.frames}`).join(" ");
}

function decode(route) {
  return route.split(" ").flatMap((step) => {
    const [keys, frames] = step.split(":");
    const held = [keys.includes("A"), keys.includes("D"), keys.includes("W")];
    return Array(Number(frames)).fill(held);
  });
}

function load() {
  return fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, "utf8")) : {};
}

function save(routes) {
  fs.writeFileSync(FILE, `${JSON.stringify(routes, null, 2)}\n`);
}

module.exports = { encode, decode, load, save };
