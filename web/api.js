import { createDemo, demoDensity, demoInsights } from './demo.js';

export function createApi({ demo = false, fetcher = (...args) => fetch(...args), now = Date.now() } = {}) {
  return demo ? demoApi(createDemo({ now })) : serverApi(fetcher);
}

// Lines on the map and in lists are one line of plain text, so markdown marks would only be noise there.
const unmarked = event => (event.k === 'tool' || !event.s ? event : {
  ...event, s: event.s.replace(/^#{1,6}\s+/, '').replace(/\*\*(?=\S)|(?<=\S)\*\*/g, '').replace(/`([^`]+)`/g, '$1'),
});

function serverApi(fetcher) {
  async function get(path, params = {}) {
    const query = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null)).toString();
    const response = await fetcher(query ? `${path}?${query}` : path);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? `HTTP ${response.status}`);
    return data;
  }
  return {
    state: () => get('/api/state'),
    async events(params) {
      const found = await get('/api/events', params);
      return { ...found, events: found.events?.map(unmarked) };
    },
    density: params => get('/api/density', params),
    body: id => get('/api/body', { id }),
    memory: () => get('/api/memory'),
    memoryItem: id => get('/api/memory/item', { id }),
    insights: params => get('/api/insights', params),
    stream({ onBatch, onIndex, onError, onOpen } = {}) {
      const source = new EventSource('/api/stream');
      source.addEventListener('batch', e => {
        const batch = JSON.parse(e.data);
        onBatch?.({ ...batch, events: batch.events?.map(unmarked) });
      });
      source.addEventListener('index', e => onIndex?.(JSON.parse(e.data)));
      source.onopen = () => onOpen?.();
      source.onerror = () => onError?.();
      return () => source.close();
    },
  };
}

function demoApi(data) {
  const sessions = data.agents.filter(a => a.kind === 'session').length;
  return {
    state: async () => ({ now: data.now, indexing: { done: sessions, total: sessions, ready: true }, places: data.places, agents: data.agents }),
    async events({ from = -Infinity, to = Infinity, limit = 20_000, agent } = {}) {
      const found = data.events.filter(e => e.t >= from && e.t <= to && (!agent || e.a === agent || e.o === agent));
      return { events: found.slice(-limit), truncated: found.length > limit };
    },
    density: async params => demoDensity(data, params),
    body: async id => ({ text: data.bodies[id] ?? data.events.find(e => e.id === id)?.s ?? '' }),
    memory: async () => data.memory,
    async memoryItem(id) {
      const text = data.memoryTexts[id];
      if (!text) throw new Error('no such note');
      return { id, name: id.split('/')[1], text };
    },
    insights: async params => demoInsights(data, params),
    stream: () => () => {},
  };
}
