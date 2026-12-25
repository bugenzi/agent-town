const TICKET = /^[A-Z]{2,5}-\d+$/;

// The tag is cut to fit the map. Running text has room for the whole name, unless the tag is a ticket id.
export const callName = agent => (TICKET.test(agent.tag ?? '') ? agent.tag : agent.name);

const ORIGINS = ['terminal', 'app', 't3', 'other'];

// Where the people here were started from. With one origin there is nothing to choose.
export function originsOf(agents) {
  const found = ORIGINS.filter(via => agents.some(a => a.via === via));
  return found.length > 1 ? found : [];
}

// The area of the last step someone took, which is not always the one they spend most time in.
export const livingIn = (agent, past) => past.findLast(e => e.a === agent.id && e.p)?.p ?? agent.place;

export function officeList(everyone, query, via = null) {
  const agents = via ? everyone.filter(a => a.via === via) : everyone;
  const byId = new Map(agents.map(a => [a.id, a]));
  const q = query.trim().toLowerCase();
  let shown = byId;
  if (q) {
    shown = new Map();
    for (const agent of agents) {
      if (!`${agent.name} ${agent.tag ?? ''} ${agent.type ?? ''}`.toLowerCase().includes(q)) continue;
      for (let a = agent; a && !shown.has(a.id); a = byId.get(a.parentId)) shown.set(a.id, a);
    }
  }
  const children = new Map();
  const roots = [];
  for (const agent of shown.values()) {
    if (agent.parentId && shown.has(agent.parentId)) {
      if (!children.has(agent.parentId)) children.set(agent.parentId, []);
      children.get(agent.parentId).push(agent);
    } else roots.push(agent);
  }
  const rows = [];
  const walk = (agent, indent) => {
    rows.push({ agent, indent });
    for (const child of (children.get(agent.id) ?? []).sort((a, b) => a.start - b.start)) walk(child, indent + 1);
  };
  for (const root of roots.sort((a, b) => b.last - a.last)) walk(root, 0);
  return rows;
}

export function sessionsByDay(agents) {
  const subagents = new Map();
  for (const a of agents) if (a.kind === 'subagent') subagents.set(a.rootId, (subagents.get(a.rootId) ?? 0) + 1);
  const groups = [];
  for (const agent of agents.filter(a => a.kind === 'session').sort((a, b) => b.start - a.start)) {
    const day = new Date(agent.start).setHours(0, 0, 0, 0);
    if (groups.at(-1)?.day !== day) groups.push({ day, rows: [] });
    groups.at(-1).rows.push({ agent, subagents: subagents.get(agent.id) ?? 0, duration: agent.last - agent.start });
  }
  return groups;
}
