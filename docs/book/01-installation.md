# 1. Installation

[🏠 Home](/README.md)

[📋 Summary](/docs/README.md)

---

## 1.1 The site

The explorer needs no installation. Open
[lepistabioinformatics.github.io/classeq2-ui](https://lepistabioinformatics.github.io/classeq2-ui/)
in a browser. The file you choose is read by the page, on your computer, and is
not sent anywhere.

## 1.2 The desktop application

The desktop application has the explorer and the
[monitor](/docs/book/04-monitor-a-detection.md). It is made for Linux on x86-64,
in two packages, on the
[page of releases](https://github.com/LepistaBioinformatics/classeq2-ui/releases/latest).

**Debian and Ubuntu.** Download the `.deb` file and install it. This is the
package to prefer:

```bash
sudo apt install ./classeq2-ui-*-amd64.deb
classeq2-ui
```

**Other distributions.** The `.AppImage` file runs without installation. It
needs FUSE 2 (`libfuse.so.2`, in the package `libfuse2` or `libfuse2t64` of
Debian and Ubuntu):

```bash
chmod +x classeq2-ui-*-x86_64.AppImage
./classeq2-ui-*-x86_64.AppImage
```

> **_NOTE:_** Ubuntu 24.04 and later restrict user namespaces, on which the
> sandbox of the browser engine depends. The `.deb` package installs a profile
> of AppArmor that allows them. The AppImage cannot do it, and starts without
> the sandbox on those systems.

## 1.3 classeq2

The interface does not install classeq2. To make the files that it shows,
install the tool ([1. Installation](https://github.com/LepistaBioinformatics/classeq2/blob/main/docs/book/01-installation.md)
of the classeq2 book). The monitor starts the watcher, which is a package of its
own:

```bash
cargo install classeq-watcher
```

For the monitor use classeq2 1.0.1 or later: in 0.16.0 and 1.0.0,
`cls-watcher detect` left out the reads placed on a leaf, so the counts of their
`output` directories are low.

## 1.4 From the source

With Node.js 24 and Yarn 1:

```bash
git clone https://github.com/LepistaBioinformatics/classeq2-ui.git
cd classeq2-ui
yarn install
yarn dev            # the explorer, at http://localhost:3000
yarn dev:electron   # the desktop application
```

---

[▶️ Next | Explore a Result](/docs/book/02-explore-a-result.md)
