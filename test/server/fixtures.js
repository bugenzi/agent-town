// Synthetic transcript records in the shapes the parser reads.
let n = 0;
export const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
export const at = seconds => new Date(Date.UTC(2026, 0, 5, 10, 0, 0) + seconds * 1000).toISOString();
export const ms = seconds => Date.parse(at(seconds));
export const HOME = '/Users/sam';

export const user = (seconds, content, extra = {}) => ({
  type: 'user', uuid: uuid(), timestamp: at(seconds), cwd: `${HOME}/Documents/shop`, isSidechain: false,
  message: { role: 'user', content }, ...extra,
});
export const assistant = (seconds, block, extra = {}, message = {}) => ({
  type: 'assistant', uuid: uuid(), timestamp: at(seconds), cwd: `${HOME}/Documents/shop`, isSidechain: false,
  message: { role: 'assistant', id: `msg_${n}`, model: 'claude-test', content: [block], usage: { output_tokens: 10 }, ...message }, ...extra,
});
export const text = value => ({ type: 'text', text: value });
export const use = (id, name, input) => ({ type: 'tool_use', id, name, input });
export const result = (id, value) => ({ type: 'tool_result', tool_use_id: id, content: [text(value)] });
export const lines = records => records.map(r => `${JSON.stringify(r)}\n`).join('');

// A workflow agent first gets a copy of what the person asked, with the time they asked it, and then its own task.
export const relayed = (seconds, content) => user(seconds, `[Workflow harness — user request] The harness relays the user request below:\n  ${content}`);
export const computed = (seconds, content) => user(seconds,
  `[Workflow harness — computed task] Computed by a script. The computed task text follows:\n${content.split('\n').map(l => `  ${l}`).join('\n')}`);
