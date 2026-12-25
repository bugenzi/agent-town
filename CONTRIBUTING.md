# Contributing

Bug reports and small pull requests are welcome.

## Set up

You need Node.js 22 or newer. There are no packages to install.

```bash
npm start
```

```bash
npm run lint
```

```bash
npm test
```

Use <http://localhost:4321/?demo=1> to work with made-up data. <http://localhost:4321/art-preview.html> shows all the art on one page.

## Where things are

- `server/` reads the chats, hides secrets and serves the page.
- `web/world/` builds the map and moves the agents.
- `web/art/` draws everything. There are no image files.
- `web/ui/` holds the panels. All texts are in `web/strings.js`.
- `test/` has the same folders as the code.

## Rules

- No dependencies, no build step, no outside files or fonts.
- Draw art in code. Do not copy art from games or other projects.
- Add a test when you change behavior. Lint and tests must pass.
- **Never post real chats.** Use made-up names and keys in tests, issues and screenshots. Take screenshots in demo mode.

## A secret was shown?

That is a bug in `server/redact.js`. Open an issue that describes the *shape* of the secret, for example "`abc_` and then 40 letters". Never paste the real one. If it was real, replace it first.
