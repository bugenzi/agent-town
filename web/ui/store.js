export const CHUNK = 3_600_000;

// Events held for the map, loaded in whole hours. The hour that holds the present keeps growing, so it is never marked loaded.
export function createStore(api, now = Date.now) {
  const byId = new Map();
  const loaded = new Set();
  const pending = new Map();
  let sorted = [];
  let dirty = false;

  function add(events) {
    for (const event of events) {
      if (byId.has(event.id)) continue;
      byId.set(event.id, event);
      sorted.push(event);
      dirty = true;
    }
  }
  function all() {
    if (dirty) sorted.sort((a, b) => a.t - b.t);
    dirty = false;
    return sorted;
  }
  function firstAfter(time) {
    const list = all();
    let lo = 0;
    let hi = list.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (list[mid].t <= time) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }
  function fetchChunk(index) {
    if (loaded.has(index)) return null;
    if (!pending.has(index)) {
      const from = index * CHUNK;
      const request = api.events({ from, to: from + CHUNK - 1, limit: 50_000 }).then(({ events }) => {
        add(events);
        if (from + CHUNK <= now()) loaded.add(index);
      }).finally(() => pending.delete(index));
      pending.set(index, request);
    }
    return pending.get(index);
  }

  return {
    add,
    async ensure(from, to) {
      const requests = [];
      for (let i = Math.floor(from / CHUNK); i <= Math.floor(to / CHUNK); i++) requests.push(fetchChunk(i));
      await Promise.all(requests);
    },
    // Events with from < t <= to.
    between: (from, to) => all().slice(firstAfter(from), firstAfter(to)),
    times: () => all().map(e => e.t),
  };
}
