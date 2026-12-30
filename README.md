# classeq2 UI

The user interface of [classeq2](https://github.com/LepistaBioinformatics/classeq2),
the alignment-free phylogenetic placer of sequences. It has two parts:

- **Explorer:** opens the output of `cls place` and shows it by taxon, by
  sample and record by record, in charts and on the tree of the database. It runs in the browser, at
  [lepistabioinformatics.github.io/classeq2-ui](https://lepistabioinformatics.github.io/classeq2-ui/),
  and the file is not sent anywhere.
- **Monitor:** starts `cls-watcher detect`, or follows one that is running, and
  tells when a target is found. It is part of the desktop application, for Linux
  ([download](https://github.com/LepistaBioinformatics/classeq2-ui/releases/latest)).

![The records of a result in the explorer](/docs/images/records.png)

The interface is in English, Portuguese, Spanish and Chinese.
It shows what classeq2 wrote. The sequences are placed by classeq2,
and no result is changed. How to place sequences, and what a placement means, is in the
[classeq2 book](https://github.com/LepistaBioinformatics/classeq2/blob/main/docs/README.md).

## Documentation

[▶️ 📚 Documentation](/docs/README.md)

## License

classeq2 UI is licensed under the [Apache License, Version 2.0](LICENSE).
