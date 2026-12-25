import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStore } from './store.js';
import { createServer } from './http.js';

const home = process.env.HOST_HOME || homedir();
const root = process.env.CLAUDE_PROJECTS || join(homedir(), '.claude', 'projects');
const dataDir = process.env.DATA_DIR || fileURLToPath(new URL('../.data', import.meta.url));
const webRoot = fileURLToPath(new URL('../web', import.meta.url));
const port = Number(process.env.PORT) || 4321;
// Outside a container the loopback default keeps transcripts off the network.
const host = process.env.BIND || '127.0.0.1';

const store = createStore({ root, home, dataDir });
const server = createServer(store, { webRoot, claudeRoot: root, home });

server.listen(port, host, () => console.log(`agent town on http://localhost:${port}`));
const started = Date.now();
store.start().then(
  () => {
    const { parsed, cached } = store.stats;
    const rss = Math.round(process.memoryUsage().rss / 1048576);
    console.log(`indexed ${parsed + cached} transcripts of ${store.indexing().total} sessions in ${((Date.now() - started) / 1000).toFixed(1)} s (${cached} from cache), ${rss} MB`);
  },
  () => { console.error('indexing failed'); process.exitCode = 1; },
);

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    store.stop();
    server.close();
    server.closeAllConnections();
    process.exit(0);
  });
}
