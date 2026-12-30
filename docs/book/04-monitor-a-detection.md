# 4. Monitor a Detection

[🏠 Home](/README.md)

[📋 Summary](/docs/README.md)

---

`cls-watcher detect` places the files of reads that arrive in a directory, and
raises a notice when a target reaches a number of reads
([chapter 7](https://github.com/LepistaBioinformatics/classeq2/blob/main/docs/book/07-watch-a-directory.md) of
the classeq2 book). The monitor shows that run while it goes on. It is part of
the [desktop application](/docs/book/01-installation.md#12-the-desktop-application):
a web page cannot read those files.

![The monitor](/docs/images/monitor.png)

## 4.1 Follow a run

1. Write the configuration file
   ([7.1](https://github.com/LepistaBioinformatics/classeq2/blob/main/docs/book/07-watch-a-directory.md#71-the-configuration-file)).
2. Start the watcher in a terminal
   ([7.2](https://github.com/LepistaBioinformatics/classeq2/blob/main/docs/book/07-watch-a-directory.md#72-run-it)):

   ```bash
   cls-watcher detect -c detect.yaml
   ```

3. Open the same file in the monitor, with **Open a configuration** or from
   the terminal:

   ```bash
   classeq2-ui --config detect.yaml
   ```

The monitor only reads. It does not start or stop the watcher, and closing it
does not affect the run. It may be opened before the watcher, during the run or
after it.

**Relative paths.** The watcher reads the relative paths of the configuration
from the directory in which it was started, which the file does not tell. The
monitor takes the directory of the file. If the watcher was started elsewhere,
use **Change**, or give the directory:

```bash
classeq2-ui --config detect.yaml --base /data/run42
```

## 4.2 What is shown

The monitor looks at the `output` directory every 2 seconds. The watcher writes
there after each file
([7.4](https://github.com/LepistaBioinformatics/classeq2/blob/main/docs/book/07-watch-a-directory.md#74-what-is-written)), so the
numbers change when a file ends and not while it is read.

| Part | Content | Written by the watcher in |
|---|---|---|
| Targets | The reads of each target against its `minReads`, and when it was found | `state.json`, `report.tsv` |
| Notices | The target, its reads, and the file that took it over the limit | `state.json` |
| Files | The reads, the time taken, the error if there was one, and the reads placed on each database | `state.json` |
| Clades found | Every named clade with reads, targets or not | `report.tsv` |

The columns of Files and of Clades found sort with a click on their heads. In
Files, the number of placed reads opens those records in the explorer. The
watcher counts the refused reads and does not keep them, so the explorer gives
their number only.

A new notice is also shown by the desktop, once. Those raised before the monitor
was opened are only listed.

## 4.3 Reading it

- **A target that was found** has reads placed at its clade. It is as right as
  those placements are: read
  [7.5](https://github.com/LepistaBioinformatics/classeq2/blob/main/docs/book/07-watch-a-directory.md#75-reading-a-notice), which also
  tells how to choose `minReads`, and
  [8.4](https://github.com/LepistaBioinformatics/classeq2/blob/main/docs/book/08-reading-the-results.md#84-before-reporting-a-group-from-a-mixed-sample)
  before reporting it.
- **A target far below its limit** may be absent, or below what the depth of the
  sample can show.
- **Clades found** tells whether the reads gather on a species or stay at the
  root and at several species, the mark of a relative that the reference does
  not hold
  ([8.3](https://github.com/LepistaBioinformatics/classeq2/blob/main/docs/book/08-reading-the-results.md#83-cases-of-a-field-sample)).

## 4.4 When something is wrong

| On the screen | Cause |
|---|---|
| "The output directory does not exist" | The watcher was not started yet, or the relative paths are read from another directory. The monitor goes on when the directory appears |
| "Waiting for the first file" | No file was processed. A new file is read only after its size is the same on two scans ([7.3](https://github.com/LepistaBioinformatics/classeq2/blob/main/docs/book/07-watch-a-directory.md#73-which-files-are-read-and-when)) |
| "the field ... is missing", "a target takes one of name, taxid or clade" | The configuration has an error at the place named in the message |
| "The report does not give the reads of this target" | The file of `annotations` could not be read, so the clades of a target given by `name` or `taxid` are not known. Check its path |
| An error under the name of a file | The watcher could not read the file, and does not try again. Give the repaired file another name |
| Fewer reads than `cls place` gives | The watcher is classeq2 0.16.0 or 1.0.0. Update it, and start with an empty `output` directory |

---

[◀️ Prev | What the Screen Says](/docs/book/03-what-the-screen-says.md)

[▶️ Next | Development](/docs/book/05-development.md)
