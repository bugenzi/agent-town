import test from 'node:test';
import assert from 'node:assert/strict';
import { Pix, parseColor } from '../../web/art/pix.js';

const at = (p, x, y) => [...p.data.slice((y * p.w + x) * 4, (y * p.w + x) * 4 + 4)];

test('parseColor reads hex with and without alpha', () => {
  assert.deepEqual(parseColor('#ff8000'), [255, 128, 0, 255]);
  assert.deepEqual(parseColor('#2a2d4580'), [42, 45, 69, 128]);
});

test('rect clips at the border instead of wrapping to the next row', () => {
  const p = new Pix(4, 3);
  p.rect(2, 1, 5, 1, '#ffffff');
  assert.equal(at(p, 3, 1)[3], 255);
  assert.equal(at(p, 0, 2)[3], 0);
});

test('behind paints only where nothing was drawn yet', () => {
  const p = new Pix(3, 1);
  p.set(1, 0, '#ff0000');
  p.behind(() => p.rect(0, 0, 3, 1, '#0000ff'));
  assert.deepEqual(at(p, 0, 0), [0, 0, 255, 255]);
  assert.deepEqual(at(p, 1, 0), [255, 0, 0, 255]);
});

test('inside paints only on pixels that already exist', () => {
  const p = new Pix(3, 1);
  p.set(1, 0, '#ff0000');
  p.inside(() => p.rect(0, 0, 3, 1, '#0000ff'));
  assert.equal(at(p, 0, 0)[3], 0);
  assert.deepEqual(at(p, 1, 0), [0, 0, 255, 255]);
});

test('outline wraps the shape by one pixel and keeps the fill', () => {
  const p = new Pix(5, 5);
  p.set(2, 2, '#ffffff');
  p.outline('#2a2d45');
  assert.deepEqual(at(p, 2, 1), [42, 45, 69, 255]);
  assert.deepEqual(at(p, 2, 2), [255, 255, 255, 255]);
  assert.equal(at(p, 1, 1)[3], 0);
});

test('ellipse is symmetric in both directions', () => {
  const p = new Pix(12, 8);
  p.ellipse(1, 1, 10, 6, '#ffffff');
  for (let y = 0; y < 8; y++) for (let x = 0; x < 12; x++) {
    assert.equal(at(p, x, y)[3], at(p, 11 - x, y)[3]);
    assert.equal(at(p, x, y)[3], at(p, x, 7 - y)[3]);
  }
});

test('art stamps rows through a legend and skips dots', () => {
  const p = new Pix(3, 2);
  p.art(0, 0, ['.a.', 'aba'], { a: '#ff0000', b: '#00ff00' });
  assert.equal(at(p, 0, 0)[3], 0);
  assert.deepEqual(at(p, 1, 1), [0, 255, 0, 255]);
});

test('blit can mirror a sprite', () => {
  const src = new Pix(2, 1);
  src.set(0, 0, '#ff0000');
  const p = new Pix(2, 1);
  p.blit(src, 0, 0, { flip: true });
  assert.equal(at(p, 0, 0)[3], 0);
  assert.deepEqual(at(p, 1, 0), [255, 0, 0, 255]);
});
