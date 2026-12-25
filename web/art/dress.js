import { GROUND } from '../world/layout.js';
import { hash } from './brush.js';

const CHAIRS = ['wood', 'blue', 'red', 'wood', 'teal', 'orange'];
const SOFAS = ['coral', 'sand', 'teal', 'blue'];
const ARMCHAIRS = ['orange', 'purple', 'yellow', 'pink', 'teal'];
const OUTDOOR = { bush: 'shrub', tall: 'shrub', flower: 'wildflowers', cactus: 'wildflowers' };
const FACINGS = new Set(['up', 'down', 'left', 'right']);

const choose = (list, room, salt) => list[hash(`${salt}:${room}`) % list.length];

// Picks looks the layout leaves open: matching seats per room, office chairs at desks, plants without pots outside.
export function dressProps(layout) {
  const atDesk = new Set(layout.rooms.flatMap(r => r.seats.filter(s => s.kind === 'desk').map(s => `${s.x},${s.y}`)));
  const looseDesks = new Set(layout.props.filter(p => p.kind === 'desk').flatMap(p => Array.from({ length: p.w }, (_, i) => `${p.x + i},${p.y + p.h}`)));
  return layout.props.map(prop => {
    const dir = prop.dir ?? (FACINGS.has(prop.variant) ? prop.variant : undefined);
    const at = `${prop.x},${prop.y}`;
    switch (prop.kind) {
      case 'chair': return { ...prop, dir, variant: atDesk.has(at) || (dir === 'up' && looseDesks.has(at)) ? 'office' : choose(CHAIRS, prop.room, 'chair') };
      case 'sofa': return { ...prop, dir, variant: choose(SOFAS, prop.room, 'sofa') };
      case 'armchair': return { ...prop, dir, variant: choose(ARMCHAIRS, prop.room, 'armchair') };
      case 'plant': return layout.ground[prop.y * layout.w + prop.x] === GROUND.grass && OUTDOOR[prop.variant] ? { ...prop, variant: OUTDOOR[prop.variant] } : prop;
      default: return prop;
    }
  });
}
