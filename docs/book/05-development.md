# 5. Development

[🏠 Home](/README.md)

[📋 Summary](/docs/README.md)

---

## 5.1 The code

One Next.js static export serves both the site and the desktop application.

| Path | Content |
|---|---|
| `src/lib/results/` | The reader of the output of `cls place`, the store of the records, the filter, the tree, the TSV files |
| `src/components/explorer/`, `src/components/monitor/` | The two parts of the interface |
| `src/i18n/` | Every text on the screen, one file for each language in `locales/`. `messages.ts` lists the languages, and `en.ts` is the one that the others follow |
| `electron/` | The desktop application. `detect.ts` reads the configuration and the `output` directory of the watcher; `watcher.ts` finds, starts and stops it |
| `tests/fixtures/` | Outputs of classeq2 used by the tests |

The records stay in a web worker, in columns. The page asks it questions (the
totals, a page of groups, some rows) and never holds all the records, which is
what keeps it responsive with a million of them.

To see the changes while they are made:

```bash
yarn dev                                    # the explorer, at http://localhost:3000
yarn dev:electron --config detect.yaml      # the desktop application
```

The second opens the window on the same development server. A change of the page
appears in it at once, and a change under `electron/` opens it again. It keeps
its settings apart from those of the installed application.

## 5.2 What it takes from classeq2

The interface depends on formats that do not change inside a major version of
classeq2:

| Format | Read in | Described in |
|---|---|---|
| Records, YAML and JSONL | `src/lib/results/parse.ts` | [3.2](https://github.com/LepistaBioinformatics/classeq2/blob/main/docs/book/03-place-sequence-cli.md#32-output-format) |
| Messages of `code` | `src/lib/results/reasons.ts` | [3.9](https://github.com/LepistaBioinformatics/classeq2/blob/main/docs/book/03-place-sequence-cli.md#39-statuses-messages-and-errors) |
| Tree of a database, JSON | `src/lib/results/tree.ts` | [3.7](https://github.com/LepistaBioinformatics/classeq2/blob/main/docs/book/03-place-sequence-cli.md#37-naming-the-clades-annotations--a) |
| Annotations | `electron/detect.ts` | [3.7](https://github.com/LepistaBioinformatics/classeq2/blob/main/docs/book/03-place-sequence-cli.md#37-naming-the-clades-annotations--a) |
| Configuration of the watcher | `electron/detect.ts` | [7.1](https://github.com/LepistaBioinformatics/classeq2/blob/main/docs/book/07-watch-a-directory.md#71-the-configuration-file) |
| `output` directory | `electron/detect.ts` | [7.4](https://github.com/LepistaBioinformatics/classeq2/blob/main/docs/book/07-watch-a-directory.md#74-what-is-written) |

`placement.clade` is a number for an internal clade and an object for a leaf.
Messages carry names and counts, so they are known by their beginning. When
classeq2 gains a message, add it to `reasons.ts`, to each file of `locales/` and to
[3.2](/docs/book/03-what-the-screen-says.md#32-the-labels) of this book; until
then its label is "Other".

## 5.3 Tests

```bash
yarn typecheck
yarn test           # the reader, the store, the filter, the watcher files
yarn playwright install chromium
yarn e2e            # the site, in a browser
yarn e2e:electron   # the desktop application
```

A text that is missing in a language is an error of `yarn typecheck`, and a wrong
placeholder one of `yarn test`. The errors of a configuration file, and those of the
watcher, are in English in every language.

The unit tests compare the counts of the explorer with the report expected for
the sample of the `xan-gyrb` database.

## 5.4 Publish

- **The site:** a merge to `main` runs the tests and publishes it.
- **The desktop application:** a tag `vX.Y.Z`, equal to the `version` of
  `package.json`, builds the packages and makes the release.

`yarn package` builds the packages into `release/`.

---

[◀️ Prev | Monitor a Detection](/docs/book/04-monitor-a-detection.md)
