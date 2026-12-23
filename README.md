# Gravity

An arcade space game for the browser. Fly your spaceship 🚀 to the target without crashing into the planets, whose gravity bends your path along the way.

**[Play it here](https://girgetto.github.io/gravity/)**

Curious how it works? The **[wiki](https://girgetto.github.io/gravity/wiki.html)** explains each feature, with the code behind it.

## Controls

| Key | Action |
| --- | --- |
| `Enter` | Start, or play again |
| `W` | Thrust forward |
| `A` | Turn left |
| `D` | Turn right |

You need a keyboard to play.

## How to play

- Reach the green target beacon to clear the level. There is a warm-up with no planets, then 11 levels.
- Every planet pulls you in. The heavier it is, the stronger and wider its pull. It bends space around it: the stars behind it curve into arcs, which grow brighter while it has hold of you.
- There is almost no friction in space, so you keep drifting after you release the thrust. Use that, and the planets' gravity, to slingshot around them.
- The screen edges barely bounce you back, and drag on you as you slide along them.
- If you hit a planet, your ship explodes and restarts from the left side. The clock keeps running.
- Each level has its own timer. If it runs out, the game is over.
- Clearing a level is worth 1000 points plus a bonus for the time left. Your high score is saved in your browser.

## The story

Each commit link below opens the code as it was at that moment.

Gravity started in 2018 as a project at the Ironhack coding bootcamp. It was called IronSpace back then, and the target was the Ironhack logo ([`ee8bcc4`](https://github.com/Girgetto/gravity/tree/ee8bcc47392ca628dbbe15b4c108e14dcb1483f6), March 2018).

In the years since, it has mainly been a playground for testing AI. In 2021 that meant training a neural network with TensorFlow.js to fly the ship ([`f94e414`](https://github.com/Girgetto/gravity/tree/f94e414cbcbcce529274260e0cb20edaa310434a)), an experiment removed in 2023 ([`94fa75d`](https://github.com/Girgetto/gravity/tree/94fa75d1f0b7b22b5f66d3dca2e0898e962a6d4f)). More recently it has meant building the game with AI coding assistants, including the procedurally generated 3D planets ([`53ff6bc`](https://github.com/Girgetto/gravity/tree/53ff6bc420d758dce1eedf4ea925795a782ce891)), ship and target ([`ee417bd`](https://github.com/Girgetto/gravity/tree/ee417bd3f0afbec37751d7ac9167efbcc82c588b)) and stars ([`760c618`](https://github.com/Girgetto/gravity/tree/760c6187cee00fdf74bf3ee8f818eb8af6651804)).

## Run it locally

There is nothing to build or install. Clone the repository and serve the folder:

```bash
git clone https://github.com/Girgetto/gravity.git
cd gravity
python3 -m http.server 8000
```

Then open <http://localhost:8000>. The game loads jQuery from a CDN, so you need an internet connection.

It is written in plain JavaScript and drawn on an HTML canvas. Every push to `master` is also deployed to itch.io, once the tests pass. GitHub Pages publishes on its own, without waiting for them.

## Tests

```bash
npm test
```

This needs Node 22 and nothing else to install. For each level it replays a saved winning route (`test/routes.json`) through the game loop. If a change breaks a route, it searches for a new one, holding the keys for at least 0.3 seconds at a time, which takes longer. Run `npm run routes` to save what it finds. It shows that a level can be finished, not that it is easy. On GitHub they run on every push to `master`, before the itch.io deploy, and on pull requests that touch the levels, the physics, the game loop or the tests.
