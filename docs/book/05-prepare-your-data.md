# 5. Prepare Your Data

[🏠 Home](/README.md)

[📋 Summary](/docs/README.md)

---

A few minutes spent on the names of the reads, before `cls place`, decide how
much the interface can show. This chapter is a guide to that preparation, with
commands to copy.

**In short:**

1. Start the name of each read with its sample and a `|`: `leaf1|read001`.
2. Put all the samples in one file, and place them in one run.
3. Give the annotations of the database, with `-a`.
4. Give the output a name that says what it is.

## 5.1 How the interface knows the sample

It looks only at the **name of the read**. The sample is everything before the
first separator:

```text
>leaf1|read001
 ^^^^^ ^^^^^^^
 sample  the read
```

The name of the file is not used, and `cls place` does not write it in the
result. If the reads do not name their sample, nothing after that can tell it.

Most reads leave the sequencer without the name of the sample:

| Source | Name of a read | What to do |
|---|---|---|
| Illumina | `M00123:45:000-ABC:1:1101:15589:1333` | Add the sample. This name tells the machine and the run |
| Oxford Nanopore | `0a1b2c3d-...` | Add the sample, or the barcode |
| SRA or ENA | `ERR3219706.152` | Nothing. The run is before the full stop, and works as the sample |

### Good names for samples

| Name | Good? | Why |
|---|---|---|
| `leaf1\|read001` | Yes | Letters and numbers, then `\|`. The interface finds the separator by itself |
| `leaf1-rep2\|read001` | Yes | Two levels: see the [replicates](/docs/book/05-prepare-your-data.md#replicates) |
| `leaf_1\|read001` | With care | The interface may cut at `_`, and join all the samples into `leaf`. Choose `\|` in "Sample name ends at the first" |
| `leaf 1\|read001` | No | Many tools cut a name at the first space, and the `\|` is lost |
| `read001\|leaf1` | No | The sample has to come first |

## 5.2 Several samples in one result

The explorer opens one file at a time. To compare samples, they have to be in
the same result. Say you have one file of reads for each sample:

```text
leaf1.fastq.gz
leaf2.fastq.gz
soil1.fastq.gz
```

**Step 1. Add the sample to the names, and join the files.** With
[SeqKit](https://bioinf.shenwei.me/seqkit/):

```bash
for file in leaf1.fastq.gz leaf2.fastq.gz soil1.fastq.gz; do
  sample=$(basename "$file" .fastq.gz)
  seqkit replace -p '^' -r "$sample|" "$file"
done | gzip > my-study.fastq.gz
```

**Step 2. Look at the result before going on.** The number of reads of each
sample:

```bash
seqkit seq -n my-study.fastq.gz | cut -d '|' -f 1 | sort | uniq -c
```

```text
    140 leaf1
    170 leaf2
    185 soil1
```

**Step 3. Place them.**

```bash
cls place -d xan-gyrb/xan-gyrb.cls -a xan-gyrb/annotations.yaml \
    --out-format jsonl -o my-study my-study.fastq.gz
```

**Step 4. Open `my-study.jsonl`** in the explorer, and choose **By sample**:

![Three samples in one result](/docs/images/many-samples.png)

The same names give the
[composition of each sample](/docs/book/02-explore-a-result.md#26-charts) in the
charts, and a [TSV file](/docs/book/02-explore-a-result.md#28-save-as-tsv) with the
taxa of each sample. To see one sample alone, click on it, or write
`q:"leaf1|"` in the filter.

### Results that you already have

If the reads had their samples in the names, there is no need to place them
again. Join the results:

```bash
cat leaf1.jsonl leaf2.jsonl > my-study.jsonl
```

This also works for YAML, but do not mix the two formats in one file. Join only
results of the **same database**, the same annotations and the same match
coverage (`-m`): the number of a clade means something only in its own database.

If the names have no sample, and each result is of one sample, add it to the
JSONL:

```bash
for sample in leaf1 leaf2; do
  sed "s/^{\"query\":\"/&$sample|/" "$sample.jsonl"
done > my-study.jsonl
```

### Replicates

Put the replicate after a `-`, before the `|`:

```text
leaf1-rep1|read001
leaf1-rep2|read001
leaf2-rep1|read001
```

One result then has two views, by what you choose in "Sample name ends at the
first":

| Choice | Samples on the screen |
|---|---|
| `-` | `leaf1`, `leaf2` |
| `\|` | `leaf1-rep1`, `leaf1-rep2`, `leaf2-rep1` |

The same works for a place, a date or a treatment. Put first what you want to
compare.

## 5.3 Recipes by tool

Use the one that you already have. All of them give names such as
`leaf1|...`.

### Files of an Illumina run

Files such as `leaf1_S1_L001_R1_001.fastq.gz` have the sample before the first
`_`:

```bash
for file in *_R1_001.fastq.gz; do
  sample=${file%%_*}
  seqkit replace -p '^' -r "$sample|" "$file"
done | gzip > my-study.fastq.gz
```

### Folders of a Nanopore run

MinKNOW makes a folder for each barcode:

```bash
for folder in fastq_pass/barcode*; do
  sample=$(basename "$folder")
  seqkit replace -p '^' -r "$sample|" "$folder"/*.fastq.gz
done | gzip > my-study.fastq.gz
```

### Cutadapt

If you already trim with [Cutadapt](https://cutadapt.readthedocs.io), change the
name in the same command. Add your adapters and other options:

```bash
cutadapt --rename='leaf1|{id}' -o leaf1.named.fastq.gz leaf1.fastq.gz
```

When Cutadapt also separates the samples by their barcodes, it can write the
name of the barcode, all in one file. `barcodes.fasta` has one sequence for each
sample, with the sample as its name:

```bash
cutadapt -g file:barcodes.fasta --discard-untrimmed \
    --rename='{adapter_name}|{id}' -o my-study.fastq.gz reads.fastq.gz
```

### VSEARCH

```bash
vsearch --fastq_filter leaf1.fastq --fastq_maxee 1 \
    --relabel 'leaf1|' --fastaout leaf1.fasta
```

The reads become `leaf1|1`, `leaf1|2` and so on. Their first names are lost, so
keep the original file if you will need to go back to them.

### Nothing installed

`awk` is in every Linux and macOS. This writes FASTA, which `cls place` also
takes:

```bash
for file in *.fastq.gz; do
  sample=$(basename "$file" .fastq.gz)
  gzip -dc "$file" | awk -v s="$sample" '
    NR % 4 == 1 { print ">" s "|" substr($0, 2) }
    NR % 4 == 2'
done > my-study.fasta
```

## 5.4 Numbers that mean what they seem to

The interface counts **records**: one sequence in the file is one in the count.
Some common steps change what this means.

- **Paired reads.** The two reads of a pair come from one fragment. If you place
  both, each fragment counts twice. Merge them, for example with
  [fastp](https://github.com/OpenGene/fastp), or place only R1:

  ```bash
  fastp -i leaf1_R1.fastq.gz -I leaf1_R2.fastq.gz \
      --merge --merged_out leaf1.fastq.gz
  ```

  Only the pairs that overlap are merged.

- **Unique sequences.** After `vsearch --fastx_uniques --sizeout`, a sequence
  found 300 times is one record, `leaf1|1;size=300`, and counts as 1. Place the
  reads from before that step, or bring the copies back:

  ```bash
  vsearch --rereplicate unique.fasta --relabel 'leaf1|' --output leaf1.fasta
  ```

- **ASVs and OTUs.** The sequences that DADA2 or QIIME 2 give at the end are
  shared by all the samples, and how many reads each sample has is in another
  table. The interface does not read that table. To compare samples, place the
  reads of each one.

- **Contigs.** One contig is one record, whatever its depth. The counts tell how
  many contigs were placed, and not how abundant the organism is.

- **Samples of different sizes.** Compare the percentages, and not the counts.
  The charts of composition already do so.

- **Repeated names.** If two reads have the same name, both are counted, but you
  cannot tell one from the other in the records.

## 5.5 Running `cls place`

| Do this | And the interface can |
|---|---|
| Give the annotations, `-a` | Show names. Without them every record is an "unnamed clade" |
| Choose `-m` for your kind of sample ([3.4](https://github.com/LepistaBioinformatics/classeq2/blob/main/docs/book/03-place-sequence-cli.md#choosing-the-match-coverage--m)) | Compare samples fairly, if it is the same for all |
| Use `--out-format jsonl` | Open large results faster |
| Keep the evidence rule on, as it is by default | Show coverage and evidence |
| Write the tree of the database once ([2.7](/docs/book/02-explore-a-result.md#27-the-tree)) | Show the reads on the tree |

**The name of the output** is the title on the screen and the start of the names
of the files that you save. `soybean-2026-gyrb` says more than `result`. Do not
use a full stop in it: with `-o soybean.v2`, `cls place` takes `.v2` as an
extension, and writes `soybean.jsonl`.

**A very large result** can be tried first with a part of the reads. This takes
about one in ten, at random, from all the samples:

```bash
seqkit sample -p 0.1 -s 11 my-study.fastq.gz -o part.fastq.gz
```

## 5.6 For the monitor

`cls-watcher detect` counts by **file**, so there the name of the file matters
as well:

- **One sample in each file, with the sample in its name:** `leaf1.fastq.gz`.
  The lists of files, the notices and the
  [chart of each target](/docs/book/04-monitor-a-detection.md) then tell the
  sample.
- **A new name for each file.** A file with a name that was already read is not
  read again
  ([7.3](https://github.com/LepistaBioinformatics/classeq2/blob/main/docs/book/07-watch-a-directory.md#73-which-files-are-read-and-when)).
- **The sample in the names of the reads too.** You can then join the files of
  `placed/` in the output directory, and compare the samples in the explorer:

  ```bash
  cat output/placed/*.xan-gyrb.jsonl > my-study.jsonl
  ```

  These files have only the reads that were placed. The refused ones are not
  there, so the percentages are of the placed reads.

## 5.7 Before you open the result

- [ ] Do the names start with the sample? `head -n 1 my-study.jsonl`
- [ ] Is the number of reads of each sample what you expect?
- [ ] Were all the samples placed on the same database, with the same `-m`?
- [ ] Did you give `-a`?

If something looks wrong on the screen:

| You see | Probable cause |
|---|---|
| One sample only | The names have no sample, or the separator is wrong. Try another in "Sample name ends at the first" |
| As many samples as reads | "whole name" is chosen, or no character of the names is a separator |
| Samples such as `M00123` | That is the name of the sequencer. Add the sample to the names |
| "unnamed clade" everywhere | The run had no `-a` |
| Almost all refused | It may be right, in a mixed sample. See [3.5](https://github.com/LepistaBioinformatics/classeq2/blob/main/docs/book/03-place-sequence-cli.md#35-refused-queries) of the classeq2 book |

---

[◀️ Prev | Monitor a Detection](/docs/book/04-monitor-a-detection.md)

[▶️ Next | Development](/docs/book/06-development.md)
