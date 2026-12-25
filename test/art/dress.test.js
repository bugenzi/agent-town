import test from 'node:test';
import assert from 'node:assert/strict';
import { dressProps } from '../../web/art/dress.js';
import { smallLayout } from './helpers.js';

const withProps = props => ({ ...smallLayout(), props });

test('desk chairs are office chairs, chairs around a table share one other look per room', () => {
  const chairs = [2, 4, 6].map(x => ({ kind: 'chair', x, y: 7, w: 1, h: 1, variant: 'down', dir: 'down', room: 'special:home' }));
  const desk = { kind: 'chair', x: 13, y: 7, w: 1, h: 1, variant: 'up', dir: 'up', room: 'repo:alpha' };
  const [a, b, c, d] = dressProps(withProps([...chairs, desk]));
  assert.equal(d.variant, 'office');
  assert.notEqual(a.variant, 'office');
  assert.equal(new Set([a.variant, b.variant, c.variant]).size, 1);
  assert.equal(a.dir, 'down');
});

test('sofas of one room share a colour', () => {
  const sofas = [3, 6].map(y => ({ kind: 'sofa', x: 3, y, w: 3, h: 1, variant: 'up', dir: 'up', room: 'special:home' }));
  const [a, b] = dressProps(withProps(sofas));
  assert.equal(a.variant, b.variant);
});

test('plants in the grass grow without a pot, plants indoors keep theirs', () => {
  const plant = (x, y, variant) => ({ kind: 'plant', x, y, w: 1, h: 1, variant, room: null });
  const [bush, flower, inside] = dressProps(withProps([plant(3, 0, 'bush'), plant(5, 1, 'flower'), plant(10, 9, 'bush')]));
  assert.equal(bush.variant, 'shrub');
  assert.equal(flower.variant, 'wildflowers');
  assert.equal(inside.variant, 'bush');
});

test('a facing that is only given as the variant is understood', () => {
  const [chair] = dressProps(withProps([{ kind: 'chair', x: 4, y: 7, w: 1, h: 1, variant: 'left', room: 'special:home' }]));
  assert.equal(chair.dir, 'left');
});

test('the layout itself is not changed', () => {
  const layout = smallLayout(), before = JSON.stringify(layout.props);
  dressProps(layout);
  assert.equal(JSON.stringify(layout.props), before);
});
