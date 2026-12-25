# Agent Town

Watch your Claude Code agents work, as a pixel art office in your browser.

![A pixel art office with a room for every project](docs/office.jpg)

Every project folder is an area in the office. Your sessions and their sub-agents walk in, sit down at a desk and work. Click one to see what it is doing and who it talks to.

![One agent selected, with its activity on the right](docs/agent.jpg)

The pictures come from the built-in demo. Its agents, projects and messages are made up.

## Run it

You need [Node.js](https://nodejs.org) 22 or newer. There is nothing else to install.

```bash
git clone https://github.com/bugenzi/agent-town.git
cd agent-town
npm start
```

Open <http://localhost:4321>. To stop it, press Ctrl+C in the terminal.

No sessions yet, or just want a look? Open <http://localhost:4321/?demo=1>.

### With Docker

```bash
docker compose up -d
```

This mounts only `~/.claude/projects`, read-only. `docker compose down` stops it.

## What you see

| On the map | What it is |
| --- | --- |
| Area with desks | A project folder |
| Person | A Claude Code session |
| Smaller person | A sub-agent |
| Sitting at a desk | The agent is working |
| Service room | A service the agent uses, such as GitHub or Linear |
| Lounge | Where agents rest |

You can watch live, or replay the past at up to 300x. The other pages show conversations, numbers, your memory notes and a list of all sessions.

| Key | Action |
| --- | --- |
| Arrows | Move the map |
| `+` `-` | Zoom |
| Space | Play or pause |
| `L` | Back to live |
| Ctrl/Cmd+F | Search agents |
| Esc | Close |

## Your data stays on your machine

- **It reads** `~/.claude/projects`: the chats Claude Code saves there, and your memory notes. It never changes them.
- **It writes** only a cache in `.data/`, with short pieces of your chats. Delete the folder any time.
- **It sends nothing out.** It loads no outside files and has no tracking. It listens on `127.0.0.1` only.
- **It hides secrets** such as API keys, passwords, tokens and email addresses before showing or caching text. This is a best effort. A password written in a normal sentence, or a key type it does not know, can still show.

There is no login. Do not put it on a network or a public server, and look closely at a screenshot of your own sessions before you share it.

## Settings

Set these as environment variables, for example `PORT=5000 npm start`.

| Name | Default | What it does |
| --- | --- | --- |
| `PORT` | `4321` | Port of the page |
| `CLAUDE_PROJECTS` | `~/.claude/projects` | Folder with the chats |
| `DATA_DIR` | `.data` | Folder for the cache |
| `HOST_HOME` | your home folder | Home folder used in the chats, needed in Docker |
| `BIND` | `127.0.0.1` | Address to listen on. Leave it, unless you run in a container |

## If something is wrong

- **The map is empty.** Check that `~/.claude/projects` has folders in it. If your chats are elsewhere, set `CLAUDE_PROJECTS`.
- **`EADDRINUSE`.** Another program uses the port. Start with another one: `PORT=5000 npm start`.
- **"host not allowed".** Open the page as `localhost` or `127.0.0.1`. Other names are refused on purpose.
- **The first start is slow.** It reads all your chats once. The next start uses the cache.
- **Something looks out of date.** Stop it, delete `.data/`, and start again.

## References

- [Claude Code](https://claude.com/claude-code) writes the chats this app reads.
- All art is drawn by the code in `web/art/`. There are no image files or fonts from others.
- Want to help? See [CONTRIBUTING.md](CONTRIBUTING.md).

This is a hobby project. It is not made or endorsed by Anthropic.

## License

[MIT](LICENSE)
