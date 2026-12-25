// Synthetic places for the world tests. All names are invented.
const REPOS = ['harbor', 'atlas', 'lantern', 'pebble', 'quill', 'meadow', 'falcon', 'orbit', 'tundra', 'velvet', 'willow',
  'comet', 'drift', 'ember', 'fjord', 'grove', 'ivory', 'juniper', 'kelp', 'lichen', 'marble'];
const SERVICES = ['tickets', 'alerts', 'codehost', 'sketches', 'chat', 'wiki', 'calendar', 'metrics'];

export const SPECIALS = ['special:lounge', 'special:library', 'special:web', 'special:home', 'special:docker'];

export const repo = (name, weight = 100) => ({ id: `repo:${name}`, kind: 'repo', name, district: null, weight, last: 0 });
export const service = (name, weight = 100) => ({ id: `service:${name}`, kind: 'service', name, district: null, weight, last: 0 });
export const special = (id, name = id.slice(8)) => ({ id, kind: 'special', name, district: null, weight: 1, last: 0 });

const named = (list, i) => list[i % list.length] + (i < list.length ? '' : `-${Math.floor(i / list.length) + 1}`);

// About one service per four repos, with the long-tailed weights real projects have.
export function town(count) {
  const places = [];
  let repos = 0;
  let services = 0;
  for (let i = 0; i < count; i++) {
    const weight = Math.round(9000 / (i + 1) ** 1.3) + 3;
    if (i % 5 === 3) places.push(service(named(SERVICES, services++), weight));
    else places.push(repo(named(REPOS, repos++), weight));
  }
  return places;
}
