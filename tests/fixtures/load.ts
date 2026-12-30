import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseResults } from "@/lib/results/parse";
import { ResultStore } from "@/lib/results/store";
import type { ResultRecord } from "@/lib/results/types";

export const fixturePath = (name: string) => fileURLToPath(new URL(name, import.meta.url));
export const fixture = (name: string) => readFileSync(fixturePath(name), "utf8");

/** A stream in small pieces, so that lines and characters are cut in the middle. */
export function streamOf(text: string, piece = 1009): ReadableStream<Uint8Array> {
  const bytes = new TextEncoder().encode(text);
  let at = 0;
  return new ReadableStream({
    pull(controller) {
      if (at >= bytes.length) controller.close();
      else controller.enqueue(bytes.slice(at, (at += piece)));
    },
  });
}

export async function readRecords(text: string, piece?: number) {
  const records: ResultRecord[] = [];
  const report = await parseResults(streamOf(text, piece), { onRecord: (record) => records.push(record) });
  return { records, report };
}

export async function storeOf(text: string): Promise<ResultStore> {
  const store = new ResultStore();
  await parseResults(streamOf(text, 65536), { onRecord: (record) => store.add(record) });
  return store;
}
