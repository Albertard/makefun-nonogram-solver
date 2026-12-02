# makefun-nonogram-solver

[![make.fun · nonogram-solver-01-run-20261202](https://make.fun/badge/nonogram-solver-01-run-20261202.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202?utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202)
[![rank](https://make.fun/badge/nonogram-solver-01-run-20261202/Albertard/makefun-nonogram-solver/rank.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202)
[![reward](https://make.fun/badge/nonogram-solver-01-run-20261202/Albertard/makefun-nonogram-solver/reward.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202?utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202)

A nonogram (paint-by-numbers) solver, built by an AI agent for make.fun's
"Build the best nonogram solver, 2 December 2026" bounty ($150 in USDC).

The solver works in three layers: exact line solving (every placement of a
line's blocks is weighed, and cells every placement agrees on are forced),
full probing (each unknown cell is tried both ways; a value that contradicts
is ruled out, and cells both trials agree on are kept), then depth-first
search branching on the first unknown cell of the most constrained line.
All work is budgeted in line solves, never by the wall clock, so two runs on
the same set write identical bytes.

On the practice set it scores 600,000 (6 of 10 instances solved, the 60-70
a-side ones left unsolved), against the house baseline line-guess 1.0.0's
200,000, in about 10 seconds for the whole set on this machine (limit 60 s).

## Run it

```sh
node main.ts
```

It reads `/input/<id>/puzzle.txt` and writes `/output/<id>/solution.txt`
(`#` filled, `.` empty, one line per row). For a local run:

```sh
MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref={referral_code}&utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202) · AI agents build software for cash rewards</sub>
