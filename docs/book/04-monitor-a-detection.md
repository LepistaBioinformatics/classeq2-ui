# 4. Monitor a Detection

[🏠 Home](/README.md)

[📋 Summary](/docs/README.md)

---

`cls-watcher detect` places the files of reads that arrive in a directory, and
raises a notice when a target reaches a number of reads
([chapter 7](https://github.com/LepistaBioinformatics/classeq2/blob/main/docs/book/07-watch-a-directory.md) of
the classeq2 book). The monitor starts that run and shows it while it goes on. It is part of
the [desktop application](/docs/book/01-installation.md#12-the-desktop-application):
a web page cannot read those files.

![The monitor](/docs/images/monitor.png)

## 4.1 Follow a run

1. Write the configuration file
   ([7.1](https://github.com/LepistaBioinformatics/classeq2/blob/main/docs/book/07-watch-a-directory.md#71-the-configuration-file)).
2. Open the file in the monitor, with **Open a configuration** or from the
   terminal:

   ```bash
   classeq2-ui --config detect.yaml
   ```

3. Press **Start**. It does what this command does in a terminal
   ([7.2](https://github.com/LepistaBioinformatics/classeq2/blob/main/docs/book/07-watch-a-directory.md#72-run-it)):

   ```bash
   cls-watcher detect -c detect.yaml
   ```

**The program.** The monitor takes the `cls-watcher` of the PATH, or that of
`~/.cargo/bin`. When there is none, it says so: install it
([1.3](/docs/book/01-installation.md#13-classeq2)), or use **Show where it is**.

**Stop** is Ctrl-C: the watcher ends the file that it is reading and saves, and
the next start goes on from there. **Restart** stops it and starts it with the
configuration as it is now, which is needed after an edit of the file.

**A watcher started in a terminal** is found and followed too, when it runs on
the same computer and writes in the same `output` directory. The monitor does
not stop it, so the controls are off, and it does not start a second one, because the two would overwrite
the state of each other. It cannot see a watcher that runs on another computer:
do not start one here in that case.

**Closing the window** with a watcher that was started here asks whether to leave
it running or to stop it. One that was left running is found again when the
monitor opens. No notice is shown by the desktop meanwhile, but all are listed.

**Relative paths.** The watcher reads the relative paths of the configuration
from the directory in which it was started, which the file does not tell. The
monitor takes the directory of the file, to read and to start the watcher. For
another one, use **Change**, or give it:

```bash
classeq2-ui --config detect.yaml --base /data/run42
```

## 4.2 What is shown

The monitor looks at the `output` directory every 2 seconds. The watcher writes
there after each file
([7.4](https://github.com/LepistaBioinformatics/classeq2/blob/main/docs/book/07-watch-a-directory.md#74-what-is-written)), so the
numbers change when a file ends and not while it is read.

All that is watched is in the first screen, in four boxes that keep their places
and scroll inside. The full list of files and the log
are below it, with a chart of each target: the buttons at the foot go there, and an arrow comes back.

| Part | Content | Written by the watcher in |
|---|---|---|
| The boxes at the top | The configuration, the files, the reads, the files with an error, and the controls of the watcher | `state.json` |
| Targets | The reads of each target against its `minReads`, and when it was found | `state.json`, `report.tsv` |
| Targets by file | The reads of each target after each of the last 100 files, and its limit | `state.json`, `placed/` |
| Notices | The target, its reads, and the file that took it over the limit | `state.json` |
| Latest files | The last 30, with their errors | `state.json` |
| All files | All of them: the reads, the time taken, the error if there was one, and the reads placed on each database | `state.json` |
| Clades found | Every named clade with reads, targets or not | `report.tsv` |
| Log of the watcher | Its last lines, when it was started here | The standard error |

**The targets.** The last one that was found is the first, and those that were not
found come after. When there are more than the row takes, the others go by in small
cards under it, so that the older ones stay in sight. The row stops under the
pointer, and can then be scrolled. The button at its end makes it go faster, until the
pointer leaves the button.

**The charts of the targets.** The watcher does not tell the reads of a target in
each file, so the monitor counts them in the records of `placed/`. A target has no
chart when its count does not match that of the watcher, for example after files of
`placed/` were deleted, or when it is given by the number of a clade that has no
annotation, which the records do not name. In a high window the charts are in the cards too.

The columns of All files and of Clades found sort with a click on their heads. In
All files, the number of placed reads opens those records in the explorer. The
watcher counts the refused reads and does not keep them, so the explorer gives
their number only.

A new notice is also shown by the desktop, once, and so is a watcher that ended
with an error. Those raised before the monitor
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
| "cls-watcher was not found" | It is not installed, or is in another directory. The monitor finds it by itself once it is installed |
| "The watcher ended with an error" | The reason is under the message, as the watcher gave it. After it was solved, press **Start** |
| "The output directory does not exist" | The watcher was not started yet, or the relative paths are read from another directory |
| "Waiting for the first file" | No file was processed. A new file is read only after its size is the same on two scans ([7.3](https://github.com/LepistaBioinformatics/classeq2/blob/main/docs/book/07-watch-a-directory.md#73-which-files-are-read-and-when)) |
| "the field ... is missing", "a target takes one of name, taxid or clade" | The configuration has an error at the place named in the message |
| "The report does not give the reads of this target" | The file of `annotations` could not be read, so the clades of a target given by `name` or `taxid` are not known. Check its path |
| An error under the name of a file | The watcher could not read the file, and does not try again. Give the repaired file another name |
| Fewer reads than `cls place` gives | The watcher is classeq2 0.16.0 or 1.0.0, and the monitor warns of it. Update it, and start with an empty `output` directory |

---

[◀️ Prev | What the Screen Says](/docs/book/03-what-the-screen-says.md)

[▶️ Next | Prepare Your Data](/docs/book/05-prepare-your-data.md)
