// 4-directional A*. The path holds both ends. A solid start is allowed, a solid target is not.

const STEP = 100;
const SLOW = 600;
const TURN = 1;
const CLOSER = 1 / 1024;    // among equal routes, expand the tile nearest to the target first
const DX = [1, 0, -1, 0];
const DY = [0, 1, 0, -1];

let capacity = 0;
let stamp = 0;
let seen, closed, cost, cameBy, heapTile, heapRank;
let heapSize = 0;

function reserve(tiles) {
  if (tiles <= capacity) return;
  capacity = tiles;
  stamp = 0;
  seen = new Uint32Array(tiles);
  closed = new Uint32Array(tiles);
  cost = new Int32Array(tiles);
  cameBy = new Int8Array(tiles);
  heapTile = new Int32Array(tiles * 4 + 1);
  heapRank = new Float64Array(tiles * 4 + 1);
}

function push(tile, rank) {
  let i = heapSize++;
  while (i > 0) {
    const up = (i - 1) >> 1;
    if (heapRank[up] <= rank) break;
    heapRank[i] = heapRank[up];
    heapTile[i] = heapTile[up];
    i = up;
  }
  heapRank[i] = rank;
  heapTile[i] = tile;
}

function pop() {
  const top = heapTile[0];
  const rank = heapRank[--heapSize];
  const tile = heapTile[heapSize];
  let i = 0;
  for (;;) {
    let child = i * 2 + 1;
    if (child >= heapSize) break;
    if (child + 1 < heapSize && heapRank[child + 1] < heapRank[child]) child++;
    if (heapRank[child] >= rank) break;
    heapRank[i] = heapRank[child];
    heapTile[i] = heapTile[child];
    i = child;
  }
  heapRank[i] = rank;
  heapTile[i] = tile;
  return top;
}

export function findPath(layout, from, to) {
  const { w, h, solid, slow } = layout;
  const sx = Math.round(from.x), sy = Math.round(from.y);
  const tx = Math.round(to.x), ty = Math.round(to.y);
  const inside = (x, y) => x >= 0 && y >= 0 && x < w && y < h;
  if (!inside(sx, sy) || !inside(tx, ty)) return null;
  const start = sy * w + sx;
  const target = ty * w + tx;
  if (start === target) return [{ x: tx, y: ty }];
  if (solid[target]) return null;

  reserve(w * h);
  stamp++;
  heapSize = 0;
  seen[start] = stamp;
  cost[start] = 0;
  cameBy[start] = -1;
  push(start, 0);
  while (heapSize) {
    const tile = pop();
    if (closed[tile] === stamp) continue;
    if (tile === target) return trace(target, w);
    closed[tile] = stamp;
    const x = tile % w;
    const y = (tile - x) / w;
    for (let d = 0; d < 4; d++) {
      const nx = x + DX[d], ny = y + DY[d];
      if (!inside(nx, ny)) continue;
      const next = ny * w + nx;
      if (solid[next] || closed[next] === stamp) continue;
      const turn = cameBy[tile] !== d && cameBy[tile] !== -1 ? TURN : 0;
      const g = cost[tile] + STEP + turn + (slow && slow[next] && next !== target ? SLOW : 0);
      if (seen[next] === stamp && cost[next] <= g) continue;
      seen[next] = stamp;
      cost[next] = g;
      cameBy[next] = d;
      const ahead = Math.abs(tx - nx) + Math.abs(ty - ny);
      push(next, g + (STEP + CLOSER) * ahead);
    }
  }
  return null;
}

function trace(target, w) {
  const path = [];
  for (let tile = target; ;) {
    const x = tile % w;
    const y = (tile - x) / w;
    path.push({ x, y });
    const d = cameBy[tile];
    if (d === -1) return path.reverse();
    tile -= DY[d] * w + DX[d];
  }
}
