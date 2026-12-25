// A small software pixel buffer. All art is painted here with whole pixels, because canvas
// paths anti-alias and would blur the pixel look. It also runs in node, so art is testable.

const colors = new Map();

export function parseColor(hex) {
  let c = colors.get(hex);
  if (!c) {
    const n = i => parseInt(hex.slice(i, i + 2), 16);
    c = [n(1), n(3), n(5), hex.length > 7 ? n(7) : 255];
    colors.set(hex, c);
  }
  return c;
}

const clamp = v => Math.max(0, Math.min(255, Math.round(v)));
const toHex = v => clamp(v).toString(16).padStart(2, '0');

export function mix(a, b, t) {
  const x = parseColor(a), y = parseColor(b);
  return '#' + [0, 1, 2].map(i => toHex(x[i] + (y[i] - x[i]) * t)).join('');
}

export class Pix {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.data = new Uint8ClampedArray(w * h * 4);
    this.mode = 'over';
  }

  set(x, y, hex) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return this;
    const d = this.data, i = (y * this.w + x) * 4;
    if (this.mode === 'behind' && d[i + 3]) return this;
    if (this.mode === 'inside' && !d[i + 3]) return this;
    const c = parseColor(hex);
    const a = c[3] / 255;
    if (a === 1 || !d[i + 3]) {
      d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = c[3];
      return this;
    }
    for (let k = 0; k < 3; k++) d[i + k] += (c[k] - d[i + k]) * a;
    d[i + 3] = Math.max(d[i + 3], c[3]);
    return this;
  }

  has(x, y) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h && this.data[(y * this.w + x) * 4 + 3] > 0;
  }

  hexAt(x, y) {
    if (!this.has(x, y)) return null;
    const i = (y * this.w + x) * 4;
    return '#' + [0, 1, 2].map(k => toHex(this.data[i + k])).join('');
  }

  behind(paint) { return this.withMode('behind', paint); }
  inside(paint) { return this.withMode('inside', paint); }

  withMode(mode, paint) {
    const before = this.mode;
    this.mode = mode;
    paint(this);
    this.mode = before;
    return this;
  }

  rect(x, y, w, h, c) {
    for (let j = Math.max(0, y); j < Math.min(this.h, y + h); j++) {
      for (let i = Math.max(0, x); i < Math.min(this.w, x + w); i++) this.set(i, j, c);
    }
    return this;
  }

  // A rectangle with `cut` corner pixels stepped off, the usual pixel-art rounding.
  round(x, y, w, h, c, cut = 1) {
    for (let j = 0; j < h; j++) {
      const inset = Math.max(0, cut - Math.min(j, h - 1 - j));
      this.rect(x + inset, y + j, w - inset * 2, 1, c);
    }
    return this;
  }

  frame(x, y, w, h, c, cut = 0) {
    this.rect(x + cut, y, w - cut * 2, 1, c).rect(x + cut, y + h - 1, w - cut * 2, 1, c);
    this.rect(x, y + cut, 1, h - cut * 2, c).rect(x + w - 1, y + cut, 1, h - cut * 2, c);
    for (let k = 1; k < cut; k++) {
      this.set(x + cut - k, y + k, c); this.set(x + w - 1 - cut + k, y + k, c);
      this.set(x + cut - k, y + h - 1 - k, c); this.set(x + w - 1 - cut + k, y + h - 1 - k, c);
    }
    return this;
  }

  // Outlined box: the edge colour is part of w and h.
  box(x, y, w, h, fill, edge, cut = 1) {
    this.round(x, y, w, h, edge, cut);
    return this.round(x + 1, y + 1, w - 2, h - 2, fill, Math.max(0, cut - 1));
  }

  ellipse(x, y, w, h, c) {
    const rx = w / 2, ry = h / 2;
    for (let j = 0; j < h; j++) {
      const dy = (j + 0.5 - ry) / ry;
      const half = rx * Math.sqrt(Math.max(0, 1 - dy * dy));
      const from = Math.round(rx - half);
      this.rect(x + from, y + j, w - from * 2, 1, c);
    }
    return this;
  }

  line(x0, y0, x1, y1, c) {
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.set(x0, y0, c);
      if (x0 === x1 && y0 === y1) return this;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  poly(points, c) {
    const ys = points.map(p => p[1]);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
      const hits = [];
      points.forEach(([x0, y0], i) => {
        const [x1, y1] = points[(i + 1) % points.length];
        const m = y + 0.5;
        if ((y0 <= m) !== (y1 <= m)) hits.push(x0 + (m - y0) / (y1 - y0) * (x1 - x0));
      });
      hits.sort((a, b) => a - b);
      for (let i = 0; i + 1 < hits.length; i += 2) {
        const from = Math.round(hits[i]);
        this.rect(from, y, Math.max(1, Math.round(hits[i + 1]) - from), 1, c);
      }
    }
    return this;
  }

  art(x, y, rows, legend) {
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) if (legend[row[i]]) this.set(x + i, y + j, legend[row[i]]);
    });
    return this;
  }

  outline(c) {
    const edge = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (!this.has(x, y) && (this.has(x - 1, y) || this.has(x + 1, y) || this.has(x, y - 1) || this.has(x, y + 1))) edge.push([x, y]);
    }
    edge.forEach(([x, y]) => this.set(x, y, c));
    return this;
  }

  recolor(fn) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const now = this.hexAt(x, y);
      const next = now && fn(now, x, y);
      if (next) this.set(x, y, next);
    }
    return this;
  }

  blit(src, x, y, { flip = false } = {}) {
    for (let j = 0; j < src.h; j++) for (let i = 0; i < src.w; i++) {
      const k = (j * src.w + (flip ? src.w - 1 - i : i)) * 4;
      const a = src.data[k + 3];
      if (!a) continue;
      const hex = '#' + [0, 1, 2].map(n => toHex(src.data[k + n])).join('') + (a < 255 ? toHex(a) : '');
      this.set(x + i, y + j, hex);
    }
    return this;
  }
}
