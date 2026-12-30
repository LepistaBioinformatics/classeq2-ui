import type { Leaf } from "./types";

/** The tree of a database, as `cls convert database --only-tree -f json` writes it. */

export type TreeFailure = "not-a-tree" | "other-database";

export class TreeError extends Error {
  constructor(readonly failure: TreeFailure) {
    super(failure);
  }
}

interface Written {
  id: number;
  length?: number | null;
  name?: string;
  children?: Written[];
}

export interface TreeNode {
  id: number;
  /** The place of its parent in the list, or -1. */
  parent: number;
  /** Distance from the root by the branches, from 0 to 1. */
  x: number;
  /** How many clades are above it. */
  level: number;
  /** In rows. A clade is at the middle of its children. */
  y: number;
  /** The rows of its first and last child, when they are drawn. */
  span?: [number, number];
  leaf: boolean;
  /** How many sequences of the reference are under it. */
  leaves: number;
  /** Records placed at it, and at it or under it. */
  own: number;
  under: number;
  /** The name of the sequence, for a leaf. */
  sequence?: string;
  /** From the annotations of the result: the tree has names of sequences only. */
  name?: string;
  rank?: string;
}

export interface TreeView {
  nodes: TreeNode[];
  rows: number;
  /** Records drawn, and those that no single clade holds. */
  placed: number;
  tied: number;
  refused: number;
  /** The most records placed at one clade. */
  most: number;
}

/** Nodes in the order of a walk from the root, so that a clade is followed by all that is under it. */
export class Tree {
  readonly ids: number[] = [];
  readonly at = new Map<number, number>();
  readonly parents: number[] = [];
  /** The place after the last node under each one. */
  readonly ends: number[] = [];
  readonly sequences: (string | undefined)[] = [];
  readonly leaves: number[] = [];
  readonly depths: number[] = [];
  readonly levels: number[] = [];

  constructor(text: string) {
    let root: Written;
    try {
      root = JSON.parse(text);
    } catch {
      throw new TreeError("not-a-tree");
    }
    if (!Array.isArray(root?.children)) throw new TreeError("not-a-tree");

    const stack = [{ node: root, parent: -1 }];
    while (stack.length > 0) {
      const { node, parent } = stack.pop()!;
      const children = node?.children ?? [];
      if (typeof node?.id !== "number" || !Array.isArray(children) || this.at.has(node.id)) {
        throw new TreeError("not-a-tree");
      }

      const index = this.ids.length;
      this.ids.push(node.id);
      this.at.set(node.id, index);
      this.parents.push(parent);
      this.ends.push(index + 1);
      this.sequences.push(children.length === 0 ? (node.name ?? "") : undefined);
      this.leaves.push(children.length === 0 ? 1 : 0);
      this.depths.push(parent === -1 ? 0 : this.depths[parent] + Math.max(0, node.length ?? 0));
      this.levels.push(parent === -1 ? 0 : this.levels[parent] + 1);
      for (let child = children.length - 1; child >= 0; child -= 1) stack.push({ node: children[child], parent: index });
    }

    for (let index = this.ids.length - 1; index > 0; index -= 1) {
      const parent = this.parents[index];
      this.leaves[parent] += this.leaves[index];
      this.ends[parent] = Math.max(this.ends[parent], this.ends[index]);
    }

    // A tree without lengths is drawn by its levels.
    if (this.depths.every((depth) => depth === 0)) this.levels.forEach((level, index) => (this.depths[index] = level));
    const deepest = this.depths.reduce((most, depth) => Math.max(most, depth), 0) || 1;
    this.depths.forEach((depth, index) => (this.depths[index] = depth / deepest));
  }

  isLeaf = (index: number) => this.sequences[index] !== undefined;

  /**
   * Whether a placement may come from this tree. The numbers alone do not tell
   * it, since every tree has the small ones.
   */
  holds(clade: number, annotated: Iterable<number>, leaf?: Leaf): boolean {
    const index = this.at.get(clade);
    if (index === undefined || this.isLeaf(index) !== (leaf !== undefined)) return false;
    if (leaf?.name !== undefined && leaf.name !== this.sequences[index]) return false;
    if (leaf?.parent !== undefined && leaf.parent !== this.ids[this.parents[index]]) return false;

    for (const id of annotated) {
      const above = this.at.get(id);
      if (above === undefined || above > index || index >= this.ends[above]) return false;
    }
    return true;
  }

  /**
   * What is drawn: the clades with records are open and the others closed.
   * `chosen` has the clades that the user opened (true) or closed (false).
   */
  view(
    counts: ReadonlyMap<number, number>,
    names: ReadonlyMap<number, { name: string; rank?: string }>,
    chosen: ReadonlyMap<number, boolean>,
  ): Pick<TreeView, "nodes" | "rows" | "most"> {
    const own = this.ids.map((id) => counts.get(id) ?? 0);
    const under = own.slice();
    for (let index = under.length - 1; index > 0; index -= 1) under[this.parents[index]] += under[index];

    const nodes: TreeNode[] = [];
    const drawn = new Map<number, number>();
    let rows = 0;

    for (let index = 0; index < this.ids.length; ) {
      const id = this.ids[index];
      const leaf = this.isLeaf(index);
      const open = !leaf && (chosen.get(id) ?? under[index] > 0);
      drawn.set(index, nodes.length);
      nodes.push({
        id,
        parent: index === 0 ? -1 : drawn.get(this.parents[index])!,
        x: this.depths[index],
        level: this.levels[index],
        y: open ? -1 : rows++,
        span: open ? [Infinity, -Infinity] : undefined,
        leaf,
        leaves: this.leaves[index],
        own: own[index],
        under: under[index],
        sequence: this.sequences[index],
        ...names.get(id),
      });
      index = open ? index + 1 : this.ends[index];
    }

    for (let at = nodes.length - 1; at >= 0; at -= 1) {
      const node = nodes[at];
      if (node.span) node.y = (node.span[0] + node.span[1]) / 2;
      const span = nodes[node.parent]?.span;
      if (span) {
        span[0] = Math.min(span[0], node.y);
        span[1] = Math.max(span[1], node.y);
      }
    }

    return { nodes, rows, most: own.reduce((most, count) => Math.max(most, count), 0) };
  }
}
