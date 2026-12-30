# 2. Explore a Result

[🏠 Home](/README.md)

[📋 Summary](/docs/README.md)

---

## 2.1 Open a file

The explorer opens the file that `cls place` writes with `-o`, in YAML (the
default) or JSONL ([3.2](https://github.com/LepistaBioinformatics/classeq2/blob/main/docs/book/03-place-sequence-cli.md#32-output-format) of the classeq2
book). Give the annotations of the database with `-a`, or the clades have no
names:

```bash
cls db fetch xan-gyrb
cls place -d xan-gyrb/xan-gyrb.cls -a xan-gyrb/annotations.yaml \
    --out-format jsonl -o result sequences.fasta
```

The database of this example is one of those published with classeq2
([3.8](https://github.com/LepistaBioinformatics/classeq2/blob/main/docs/book/03-place-sequence-cli.md#38-ready-made-databases-cls-db)). Choose
the file, or drop it on the page. **Open an example** loads a result made with
that database: 1,400 simulated reads, 1,000 of *Xanthomonas* and 400 of other
genera.

- Both formats give the same screen. JSONL is read faster.
- A record that cannot be read is left out, and a message gives the number of
  them and the line of the first. A run that was interrupted leaves its last
  record cut.
- The queries that `cls place` could not examine are not in this file. They are
  in the one with the extension `.error`
  ([Errors of a query](https://github.com/LepistaBioinformatics/classeq2/blob/main/docs/book/03-place-sequence-cli.md#errors-of-a-query)), which the
  explorer does not read.
- A result of one million records (about 550 MB) opened in 3 to 5
  seconds and took about 1 GB of memory, on the laptop used for the tests.

## 2.2 The three views

![The view by taxon](/docs/images/by-taxon.png)

| View | Shows | Use it to |
|---|---|---|
| **By taxon** | The records of each taxon, the most common first, and the refused ones last. "On one sequence" counts those placed on a leaf | See what was found, and whether the reads gather on a species or spread over the group |
| **By sample** | The taxa of each sample | Compare samples |
| **Records** | One line per query | Look at the placements themselves |

A click on a taxon or on a sample opens its records. The totals, beside the
list or above it on a small screen, follow the filter.

What to look for is in the classeq2 book:
[8.2](https://github.com/LepistaBioinformatics/classeq2/blob/main/docs/book/08-reading-the-results.md#82-cases-with-sequences-of-known-origin)
reads the common patterns of an isolate,
[8.3](https://github.com/LepistaBioinformatics/classeq2/blob/main/docs/book/08-reading-the-results.md#83-cases-of-a-field-sample) those of a field
sample, and
[8.4](https://github.com/LepistaBioinformatics/classeq2/blob/main/docs/book/08-reading-the-results.md#84-before-reporting-a-group-from-a-mixed-sample)
lists what to check before reporting a group. Compare the same species between
samples, and not two species inside a sample: the reads placed on a species
depend on how much of the gene tells it apart.

**The sample of a query** is the start of its name, up to a character that you
choose in "Sample name ends at the first". The explorer offers the characters
found in the names. For `ERR3219706.152`, choose the full stop. With "whole
name" each query is a sample.

![The view by sample](/docs/images/by-sample.png)

## 2.3 Filter

Type in the box and press Enter. Each filter becomes a chip, and a record must
match all of them. The buttons under the box write the beginning of a filter,
and the values are suggested as you type.

| Filter | Keeps the records | Example |
|---|---|---|
| a word | with the text in the name of the query or in the lineage | `citri` |
| `q:` | with the text in the name of the query | `q:lane1` |
| `t:` | with the text in a name of the lineage | `t:"Xanthomonas citri"` |
| `rank:` | whose taxon has the rank | `rank:species` |
| `status:` | with the status, as in the file | `status:IdentityFound` |
| `reason:` | with the reason, as listed in [3.2](/docs/book/03-what-the-screen-says.md#32-the-labels) | `reason:lowCoverage` |
| `is:` | that were placed, or refused | `is:refused` |
| `cov` | by the coverage, from 0 to 1 | `cov>=0.8` |
| `ev` | by the evidence, in k-mers | `ev>=20` |

`cov` and `ev` take `>=`, `<=`, `>` and `<`. They leave out the records without
scores: the refused ones, and every record of a run with `--no-evidence-rule`
([3.3](https://github.com/LepistaBioinformatics/classeq2/blob/main/docs/book/03-place-sequence-cli.md#33-the-evidence-rule)). Put quotes around a value
with spaces.

## 2.4 Sort

A click on the head of a column sorts the records, a second click turns the
order around, and a third gives back the order of the file. Records with no
value in the column come last. The numbers inside a name count as numbers, so
`read2` comes before `read10`.

## 2.5 The details of a record

![The details of a record](/docs/images/record.png)

A click on a record opens its details at the side: the result and what it means,
the clade, the reference sequence when there is one, the scores, and the
lineage with every tag of the annotations. Close it with Esc, with the button,
or with a click outside.

[8.1](https://github.com/LepistaBioinformatics/classeq2/blob/main/docs/book/08-reading-the-results.md#81-what-a-record-says-and-what-it-does-not)
of the classeq2 book tells what a record says and what it does not. In short,
one record is weak and a count is not.

## 2.6 Share a view

The view, the filter, the open group and the order are kept in the address of
the page. The file is not: whoever opens the link of a file read from your
computer is asked for the file.

To share the result too, put it on a web server and give its address in `p`:

```
https://lepistabioinformatics.github.io/classeq2-ui/?p=https://example.org/result.jsonl
```

The server has to let other sites read the file (the header
`Access-Control-Allow-Origin`). The address has to begin with `https`: the site
is served that way, and browsers block the rest.

---

[◀️ Prev | Installation](/docs/book/01-installation.md)

[▶️ Next | What the Screen Says](/docs/book/03-what-the-screen-says.md)
