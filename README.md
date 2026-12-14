# Aaron Cassar

A name, three changing words, a browser terminal and a theme switch. Type `help` for the site commands or `help -a` for the shell command list. The browser runs a temporary filesystem in a Web Worker. Reloading clears changes to files. The optional [local chat](docs/terminal.md#local-chat) runs on WebGPU and downloads model files only on request.

```sh
bun install --frozen-lockfile
bun run dev
```

The first dev server start or build downloads a 1.19 GB Heretic checkpoint and prepares cached static files for WebGPU. See [model preparation](docs/terminal.md#model-preparation).

Open http://localhost:5181. Before deploying, run `bun run lint`, `bun run format:check`, `bun run build`, and `bun run test`. Install the test browser once with `bunx playwright install chromium`.

GitHub Actions deploys the verified `dist/` artifact to [aaroncassar.com](https://aaroncassar.com). See [project notes](docs/README.md) for design decisions and hosting history.
