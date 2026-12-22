# Gravity

An arcade space game for the browser. Fly your spaceship 🚀 to the target without crashing into the planets, whose gravity bends your path along the way.

**[Play it here](https://girgetto.github.io/gravity/)**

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
- Every planet pulls you in. The heavier it is, the stronger and wider its pull. A dashed ring shows how far it reaches, and an arrow on your ship shows which way you are being dragged.
- There is almost no friction in space, so you keep drifting after you release the thrust. Use that, and the planets' gravity, to slingshot around them.
- The screen edges bounce you back.
- If you hit a planet, your ship explodes and restarts from the left side. The clock keeps running.
- Each level has its own timer. If it runs out, the game is over.
- Clearing a level is worth 1000 points plus a bonus for the time left. Your high score is saved in your browser.

## The story

Gravity started in 2018 as a project at the Ironhack coding bootcamp. It was called IronSpace back then, and the target was the Ironhack logo.

In the years since, it has mainly been a playground for testing AI. In 2021 that meant training a neural network with TensorFlow.js to fly the ship (removed in 2023). More recently it has meant building the game with AI coding assistants, including the procedurally generated 3D planets, ship, target and stars.

## Run it locally

There is nothing to build or install. Clone the repository and serve the folder:

```bash
git clone https://github.com/Girgetto/gravity.git
cd gravity
python3 -m http.server 8000
```

Then open <http://localhost:8000>. The game loads jQuery from a CDN, so you need an internet connection.

It is written in plain JavaScript and drawn on an HTML canvas. Every push to `master` is also deployed to itch.io.
