// Nonogram solver for make.fun's "Build the best nonogram solver, 2 December 2026".
//
// Strategy: exact line solving (every placement of a line's blocks weighed, cells
// every placement agrees on are forced), then full probing (each unknown cell tried
// both ways; a value that contradicts is ruled out, cells both trials agree on are
// kept), then depth-first search branching on the first unknown cell of the most
// constrained line. All work is budgeted in line solves, never by the wall clock,
// so two executions on the same set write identical bytes.
//
// Reads /input/<id>/puzzle.txt, writes /output/<id>/solution.txt ('#' filled,
// '.' empty, one line per row). MAKEFUN_INPUT_DIR / MAKEFUN_OUTPUT_DIR override
// the directories for local runs. Node 22, no dependencies, plain JavaScript.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const UNKNOWN = 0;
const FILLED = 1;
const EMPTY = 2;

// ---------------------------------------------------------------- puzzle input

function readPuzzle(text) {
  const lines = text.trim().split('\n');
  const [width, height] = lines[0].split(' ').map(Number);
  const clue = (l) => (l.trim() === '0' ? [] : l.trim().split(/\s+/).map(Number));
  const rows = lines.slice(1, 1 + height).map(clue);
  const cols = lines.slice(1 + height, 1 + height + width).map(clue);
  return { width, height, rows, cols };
}

function gridText(puzzle, grid) {
  const out = [];
  for (let y = 0; y < puzzle.height; y++) {
    let row = '';
    for (let x = 0; x < puzzle.width; x++) row += grid[y * puzzle.width + x] === FILLED ? '#' : '.';
    out.push(row);
  }
  return out.join('\n') + '\n';
}

function lineClue(cells) {
  const out = [];
  let run = 0;
  for (const c of cells) {
    if (c === FILLED) run++;
    else if (run > 0) {
      out.push(run);
      run = 0;
    }
  }
  if (run > 0) out.push(run);
  return out;
}

function verify(puzzle, grid) {
  const { width: W, height: H, rows, cols } = puzzle;
  const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  for (let y = 0; y < H; y++) if (!same(lineClue(grid.subarray(y * W, (y + 1) * W)), rows[y])) return false;
  for (let x = 0; x < W; x++) {
    const col = new Array(H);
    for (let y = 0; y < H; y++) col[y] = grid[y * W + x];
    if (!same(lineClue(col), cols[x])) return false;
  }
  return true;
}

// ---------------------------------------------------------------- line solving
//
// One line solved exactly: every placement of the clue's blocks consistent with
// the known cells is weighed; cells every placement agrees on are written to
// `out`. Answers false when no placement fits. Scratch arrays are reused across
// calls (allocated once per puzzle, sized to its longest line / longest clue).

function makeScratch(maxLen, maxBlocks) {
  return {
    preE: new Int32Array(maxLen + 1),
    preF: new Int32Array(maxLen + 1),
    fwd: new Uint8Array((maxBlocks + 1) * (maxLen + 1)),
    bwd: new Uint8Array((maxBlocks + 1) * (maxLen + 2)),
    canE: new Uint8Array(maxLen),
    mark: new Int32Array(maxLen + 1),
  };
}

function solveLine(line, clue, out, s) {
  const L = line.length;
  const k = clue.length;
  const { preE, preF, fwd, bwd, canE, mark } = s;
  for (let i = 0; i < L; i++) {
    preE[i + 1] = preE[i] + (line[i] === EMPTY ? 1 : 0);
    preF[i + 1] = preF[i] + (line[i] === FILLED ? 1 : 0);
  }
  const noE = (a, b) => preE[b] - preE[a] === 0;
  const noF = (a, b) => preF[b] - preF[a] === 0;
  const W1 = L + 1;
  fwd.fill(0, 0, (k + 1) * W1);
  for (let i = 0; i <= L; i++) fwd[i] = noF(0, i) ? 1 : 0;
  for (let j = 1; j <= k; j++) {
    const len = clue[j - 1];
    const base = j * W1;
    const prev = (j - 1) * W1;
    for (let i = 1; i <= L; i++) {
      let ok = 0;
      if (fwd[base + i - 1] && line[i - 1] !== FILLED) ok = 1;
      else {
        const st = i - len;
        if (st >= 0 && noE(st, i)) {
          if (j === 1) ok = fwd[st] ? 1 : 0;
          else if (st >= 1 && line[st - 1] !== FILLED && fwd[prev + st - 1]) ok = 1;
        }
      }
      fwd[base + i] = ok;
    }
  }
  if (!fwd[k * W1 + L]) return false;
  const W2 = L + 2;
  bwd.fill(0, 0, (k + 1) * W2);
  for (let i = 0; i <= L; i++) bwd[k * W2 + i] = noF(i, L) ? 1 : 0;
  for (let j = k - 1; j >= 0; j--) {
    const len = clue[j];
    const base = j * W2;
    const next = (j + 1) * W2;
    for (let i = L - 1; i >= 0; i--) {
      let ok = 0;
      if (line[i] !== FILLED && bwd[base + i + 1]) ok = 1;
      else {
        const e = i + len;
        if (e <= L && noE(i, e)) {
          if (j === k - 1) ok = bwd[k * W2 + e] ? 1 : 0;
          else if (e < L && line[e] !== FILLED && bwd[next + e + 1]) ok = 1;
        }
      }
      bwd[base + i] = ok;
    }
  }
  canE.fill(0, 0, L);
  for (let c = 0; c < L; c++) {
    if (line[c] === FILLED) continue;
    for (let j = 0; j <= k; j++) {
      if (fwd[j * W1 + c] && bwd[j * W2 + c + 1]) {
        canE[c] = 1;
        break;
      }
    }
  }
  mark.fill(0, 0, L + 1);
  for (let j = 0; j < k; j++) {
    const len = clue[j];
    for (let st = 0; st + len <= L; st++) {
      if (!noE(st, st + len)) continue;
      let left;
      if (j === 0) left = fwd[st] === 1;
      else left = st >= 1 && line[st - 1] !== FILLED && fwd[j * W1 + st - 1] === 1;
      if (!left) continue;
      const e = st + len;
      let right;
      if (j === k - 1) right = bwd[k * W2 + e] === 1;
      else right = e < L && line[e] !== FILLED && bwd[(j + 1) * W2 + e + 1] === 1;
      if (!right) continue;
      mark[st]++;
      mark[e]--;
    }
  }
  let run = 0;
  for (let c = 0; c < L; c++) {
    run += mark[c];
    const f = run > 0;
    const e = canE[c] === 1;
    if (!f && !e) return false;
    out[c] = f && e ? UNKNOWN : f ? FILLED : EMPTY;
  }
  return true;
}

// Line solving to a fixed point on `grid` (changed in place). Work is counted in
// solveLine calls against `counter` ({used, limit}); returns 'solved', 'stuck',
// 'contradiction' or 'out' (budget spent).
function lineSolve(puzzle, grid, s, counter, dirtyRows, dirtyCols) {
  const { width: W, height: H, rows, cols } = puzzle;
  const rowDirty = dirtyRows ?? new Uint8Array(H).fill(1);
  const colDirty = dirtyCols ?? new Uint8Array(W).fill(1);
  const rowBuf = new Int8Array(W);
  const rowOut = new Int8Array(W);
  const colBuf = new Int8Array(H);
  const colOut = new Int8Array(H);
  for (let more = true; more; ) {
    more = false;
    for (let y = 0; y < H; y++) {
      if (!rowDirty[y]) continue;
      rowDirty[y] = 0;
      let unknown = 0;
      for (let x = 0; x < W; x++) {
        rowBuf[x] = grid[y * W + x];
        if (rowBuf[x] === UNKNOWN) unknown++;
      }
      if (unknown === 0) continue;
      if (++counter.used > counter.limit) return 'out';
      if (!solveLine(rowBuf, rows[y], rowOut, s)) return 'contradiction';
      for (let x = 0; x < W; x++) {
        if (rowOut[x] !== rowBuf[x]) {
          grid[y * W + x] = rowOut[x];
          colDirty[x] = 1;
          more = true;
        }
      }
    }
    for (let x = 0; x < W; x++) {
      if (!colDirty[x]) continue;
      colDirty[x] = 0;
      let unknown = 0;
      for (let y = 0; y < H; y++) {
        colBuf[y] = grid[y * W + x];
        if (colBuf[y] === UNKNOWN) unknown++;
      }
      if (unknown === 0) continue;
      if (++counter.used > counter.limit) return 'out';
      if (!solveLine(colBuf, cols[x], colOut, s)) return 'contradiction';
      for (let y = 0; y < H; y++) {
        if (colOut[y] !== colBuf[y]) {
          grid[y * W + x] = colOut[y];
          rowDirty[y] = 1;
          more = true;
        }
      }
    }
  }
  for (let i = 0; i < grid.length; i++) if (grid[i] === UNKNOWN) return 'stuck';
  return verify(puzzle, grid) ? 'solved' : 'contradiction';
}

// One trial: `grid` copied, one cell set, line-solved from that cell's lines.
function trial(puzzle, grid, s, counter, cell, value) {
  const { width: W, height: H } = puzzle;
  const g = grid.slice();
  g[cell] = value;
  const dr = new Uint8Array(H);
  const dc = new Uint8Array(W);
  dr[(cell / W) | 0] = 1;
  dc[cell % W] = 1;
  const status = lineSolve(puzzle, g, s, counter, dr, dc);
  return { grid: g, status };
}

// Probing on `grid` (changed in place): line solving, then every unknown cell
// tried both ways; a value that contradicts is ruled out, cells both trials
// agree on are kept; repeats until a full pass moves nothing.
function probe(puzzle, grid, s, counter) {
  let status = lineSolve(puzzle, grid, s, counter);
  if (status !== 'stuck') return status;
  for (let moved = true; moved; ) {
    moved = false;
    for (let cell = 0; cell < grid.length; cell++) {
      if (grid[cell] !== UNKNOWN) continue;
      if (counter.used > counter.limit) return 'out';
      const a = trial(puzzle, grid, s, counter, cell, FILLED);
      if (a.status === 'solved') {
        grid.set(a.grid);
        return 'solved';
      }
      if (counter.used > counter.limit) return 'out';
      const b = trial(puzzle, grid, s, counter, cell, EMPTY);
      if (b.status === 'solved' && a.status === 'contradiction') {
        grid.set(b.grid);
        return 'solved';
      }
      if (a.status === 'contradiction' && b.status === 'contradiction') return 'contradiction';
      let changed = false;
      if (a.status === 'contradiction') {
        grid.set(b.grid);
        changed = true;
      } else if (b.status === 'contradiction') {
        grid.set(a.grid);
        changed = true;
      } else if (a.status === 'stuck' && b.status === 'stuck') {
        for (let i = 0; i < grid.length; i++) {
          if (grid[i] === UNKNOWN && a.grid[i] !== UNKNOWN && a.grid[i] === b.grid[i]) {
            grid[i] = a.grid[i];
            changed = true;
          }
        }
        if (changed) {
          status = lineSolve(puzzle, grid, s, counter);
          if (status !== 'stuck') return status;
        }
      }
      if (changed) moved = true;
    }
  }
  return 'stuck';
}

// The unknown cell to branch on: the first unknown cell of the line (row or
// column) with the fewest unknown cells.
function branchCell(puzzle, grid) {
  const { width: W, height: H } = puzzle;
  let best = -1;
  let bestCount = Infinity;
  for (let y = 0; y < H; y++) {
    let n = 0;
    let first = -1;
    for (let x = 0; x < W; x++) {
      if (grid[y * W + x] === UNKNOWN) {
        n++;
        if (first < 0) first = y * W + x;
      }
    }
    if (n > 0 && n < bestCount) {
      bestCount = n;
      best = first;
    }
  }
  for (let x = 0; x < W; x++) {
    let n = 0;
    let first = -1;
    for (let y = 0; y < H; y++) {
      if (grid[y * W + x] === UNKNOWN) {
        n++;
        if (first < 0) first = y * W + x;
      }
    }
    if (n > 0 && n < bestCount) {
      bestCount = n;
      best = first;
    }
  }
  return best;
}

// Depth-first search: probe at the root (small/medium puzzles only — on the
// 60-70 a-side puzzles probing resolves ~1 cell for tens of thousands of line
// solves, so it is skipped there), line-solve at every deeper node, branch
// on the most constrained cell. Returns {grid, solved} — the grid is a full
// solution when solved, else the best partial grid found (unknowns written '.').
function solvePuzzle(puzzle, counter) {
  const { width: W, height: H } = puzzle;
  const maxLen = Math.max(W, H);
  let maxBlocks = 0;
  for (const c of [...puzzle.rows, ...puzzle.cols]) if (c.length > maxBlocks) maxBlocks = c.length;
  const s = makeScratch(maxLen, maxBlocks);
  const start = new Int8Array(W * H);
  let solvedGrid = null;
  const useProbe = W * H <= 2500;

  const visit = (grid, depth) => {
    if (solvedGrid || counter.used > counter.limit) return;
    const status = depth === 0 && useProbe ? probe(puzzle, grid, s, counter) : lineSolve(puzzle, grid, s, counter);
    if (status === 'solved') {
      solvedGrid = grid;
      return;
    }
    if (status !== 'stuck') return;
    const cell = branchCell(puzzle, grid);
    if (cell < 0) return;
    for (const v of [FILLED, EMPTY]) {
      const g = grid.slice();
      g[cell] = v;
      visit(g, depth + 1);
      if (solvedGrid || counter.used > counter.limit) return;
    }
  };
  visit(start, 0);
  if (solvedGrid) return { grid: solvedGrid, solved: true };
  // Budget spent without a solution: fall back to the line-solved partial grid.
  const fallback = new Int8Array(W * H);
  lineSolve(puzzle, fallback, s, { used: 0, limit: 100000 });
  return { grid: fallback, solved: false };
}

// ---------------------------------------------------------------- driver
//
// Work budget per instance, in line solves, by size — the whole set shares one
// wall of 60 s, so the budget is deliberately far inside it on this machine and
// is counted in work, never in clock time, keeping both runs identical. The
// 60-70 a-side puzzles do not solve within any affordable budget, so theirs is
// capped to keep the whole set well inside the wall even on a slower grader.
function budgetFor(puzzle) {
  const cells = puzzle.width * puzzle.height;
  if (cells <= 1000) return 40000;
  if (cells <= 2500) return 120000;
  return 60000;
}

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
for (const id of readdirSync(I).sort()) {
  const puzzle = readPuzzle(readFileSync(join(I, id, 'puzzle.txt'), 'utf8'));
  const counter = { used: 0, limit: budgetFor(puzzle) };
  const { grid } = solvePuzzle(puzzle, counter);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), gridText(puzzle, grid));
}
