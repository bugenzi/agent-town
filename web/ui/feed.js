export const TALK_KINDS = new Set(['spawn', 'msg', 'report']);
// Everything that goes from one agent to another: words, and files one wrote and the other read.
export const SHARED_KINDS = new Set([...TALK_KINDS, 'file']);

// events ascend by time; the feed is newest first and each activity group lists its newest step first.
export function buildFeed(events, agentId) {
  const feed = [];
  for (let i = events.length - 1; i >= 0; i--) {
    const event = events[i];
    const own = event.a === agentId;
    if (!own && !(event.o === agentId && SHARED_KINDS.has(event.k))) continue;
    if (event.k === 'done') continue;
    if (SHARED_KINDS.has(event.k)) {
      feed.push({ type: 'talk', event, incoming: !own, otherId: own ? event.o : event.a });
    } else if (event.k === 'tool') {
      const last = feed.at(-1);
      // Some tools belong to no place, such as the task list. They are part of whatever was going on.
      if (last?.type === 'activity' && (!last.place || !event.p || last.place === event.p)) {
        last.events.push(event);
        last.place ??= event.p;
      }
      else feed.push({ type: 'activity', place: event.p, events: [event] });
    } else {
      feed.push({ type: event.k, event });
    }
  }
  return feed;
}
