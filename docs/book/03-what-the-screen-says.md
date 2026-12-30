# 3. What the Screen Says

[🏠 Home](/README.md)

[📋 Summary](/docs/README.md)

---

The words of the interface are shorter than those of the output. This chapter
gives the match, and the section of the classeq2 book that explains each thing.

## 3.1 The dots

The dots tell how far down the tree the query was resolved. Rest the pointer on
them to read the reason.

| Dots | In the totals | Status in the file | Meaning |
|---|---|---|---|
| ●●● | On one sequence | `IdentityFound` | Placed on a leaf of the reference tree |
| ●●○ | At a clade | `MaxResolutionReached` | Placed on an internal clade |
| ●○○ | Tied | `Inconclusive` | Two or more clades tie. Only with `--no-evidence-rule` |
| ○○○ | Refused | `Unclassifiable` | Not placed |

More dots are not a better result. Reads of a species that the reference holds
stop at the genus where the species share the gene, and three dots do not prove
the strain ([8.2](https://github.com/LepistaBioinformatics/classeq2/blob/main/docs/book/08-reading-the-results.md#82-cases-with-sequences-of-known-origin)).
No dot is an answer too: "not from this reference", which is what most reads of
a mixed sample are ([3.5](https://github.com/LepistaBioinformatics/classeq2/blob/main/docs/book/03-place-sequence-cli.md#35-refused-queries)).

## 3.2 The labels

The label is shown on the dots and in the details of a record, `reason:` is its
name in the [filter](/docs/book/02-explore-a-result.md#23-filter), and the
message is the one in the file.
[3.9](https://github.com/LepistaBioinformatics/classeq2/blob/main/docs/book/03-place-sequence-cli.md#39-statuses-messages-and-errors) of the
classeq2 book explains every message.

| Label | `reason:` | Message in the file |
|---|---|---|
| Leaf reached | `leafReached` | none |
| Evidence below threshold | `evidenceBelowThreshold` | `Evidence below threshold` |
| More distant than the leaves | `moreDistantThanLeaves` | `Query more distant than the clade's leaves` |
| Region shared by the reference | `noSpecificKmer` | `No k-mer specific to a child of the root` |
| Lowest common ancestor | `lcaAccepted` | `LCA Accepted` |
| Several proposals | `multipleProposals` | `Multiple proposals` |
| Not related | `notRelated` | `Query sequence "<name>" may not be related to the phylogeny` |
| No overlap | `noOverlap` | `Query sequence has no overlapping kmers with the reference tree` |
| Low coverage | `lowCoverage` | `Insufficient kmers coverage: <n>` |
| Low coverage under the root child | `lowCoverageUnderRootChild` | `Insufficient kmers coverage under the root child <clade>: <n>` |
| No decisive evidence | `noDecisiveEvidence` | `No decisive evidence among the root children: ...` |
| Tie at the root | `rootTie` | `Tie between root children ...` |
| No k-mer under the root | `noIntrospection` | `Tree introspection not possible. ...` |
| Other | `unknown` | A message that this version of the interface does not know. The details show it as it was written |

Many records with **Low coverage** where you expected placements point to the
match coverage of the run:
[Choosing the match coverage](https://github.com/LepistaBioinformatics/classeq2/blob/main/docs/book/03-place-sequence-cli.md#choosing-the-match-coverage--m).

## 3.3 The taxon

The taxon of a record is the deepest clade of its lineage that has a name in the
annotations ([3.7](https://github.com/LepistaBioinformatics/classeq2/blob/main/docs/book/03-place-sequence-cli.md#37-naming-the-clades-annotations--a)). A
record placed on a clade without a name takes the name of the nearest named
clade above it, and the details give the number of the clade itself.

"unnamed clade", with its number, means that no clade of the lineage has a name. When every record
is so, the run had no annotations: place the sequences again with `-a`.

## 3.4 The numbers

| Column | Field in the file | Meaning |
|---|---|---|
| Clade | `placement.clade` | The number of the clade in the database |
| Coverage | `scores.coverage` | The share of the k-mers of the query that are under the clade |
| Evidence | `scores.evidence` | The k-mers specific to the last clade that was entered |
| Its strongest sibling, in the details | `scores.rival` | The same count for the closest competitor |

**Coverage is not the match coverage of `-m`**, which is measured at the root. A
read that passed `-m 0.7` may show 30% here, when it was placed on a small clade
([8.1](https://github.com/LepistaBioinformatics/classeq2/blob/main/docs/book/08-reading-the-results.md#81-what-a-record-says-and-what-it-does-not)).
How evidence and rival decide a placement is in
[3.3](https://github.com/LepistaBioinformatics/classeq2/blob/main/docs/book/03-place-sequence-cli.md#33-the-evidence-rule).

---

[◀️ Prev | Explore a Result](/docs/book/02-explore-a-result.md)

[▶️ Next | Monitor a Detection](/docs/book/04-monitor-a-detection.md)
