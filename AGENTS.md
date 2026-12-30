# classeq2-ui

The user interface of [classeq2](https://github.com/LepistaBioinformatics/classeq2), an alignment-free phylogenetic placer. It shows what the tool wrote; it places no sequence.

- **Explorer** (`src/components/explorer/`, `src/lib/results/`): opens a result of `cls place`. In the browser, as a static site, and in the desktop application.
- **Monitor** (`src/components/monitor/`, `electron/`): follows, starts and stops `cls-watcher detect`. Only in the desktop application.

The code, the formats taken from classeq2, the tests and the releases are described in [docs/book/06-development.md](docs/book/06-development.md).

## Rules

- Everything written here is in English, except the translations in `src/i18n/locales/`. A text on the screen is in `en.ts` and in every other language.
- One static export serves the site and the desktop application: no server code, and the page reaches the disk only through the functions of `electron/preload.ts`.
- The site sends nothing: a file opened by the user stays on the computer.
- Records stay in the web worker. The page asks for counts and rows, and never holds them all.
- The formats belong to classeq2. Follow its book; do not change them here.
- Do not stop a watcher that this application did not start.
- A change on the screen changes `docs/` too, with its image.
- Work on a branch and open a pull request: a merge to `main` publishes the site, and a tag `vX.Y.Z` publishes the packages.

## Commands

```bash
yarn dev            # the explorer, at http://localhost:3000
yarn dev:electron   # the desktop application, following the changes
yarn typecheck
yarn test
yarn e2e
yarn e2e:electron
```
