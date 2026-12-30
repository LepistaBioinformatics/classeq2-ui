import { parseResults, ParseError } from "./parse";
import type { FromWorker, Source, ToWorker } from "./protocol";
import { ResultStore } from "./store";
import { TreeError } from "./tree";

const scope = self as unknown as DedicatedWorkerGlobalScope;
const send = (message: FromWorker) => scope.postMessage(message);
const store = new ResultStore();

const PROGRESS_MS = 100;

async function openSource(source: Source) {
  if (source.kind === "file") return { stream: source.file.stream(), total: source.file.size };
  const response = await fetch(source.url);
  if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
  // With a compressed answer the length is not that of the text.
  const encoded = response.headers.has("content-encoding");
  const length = Number(response.headers.get("content-length"));
  return { stream: response.body, total: encoded || !length ? undefined : length };
}

async function load(source: Source) {
  let last = 0;
  try {
    const { stream, total } = await openSource(source);
    const report = await parseResults(stream, {
      onRecord: (record) => store.add(record),
      onProgress: (bytes) => {
        const now = performance.now();
        if (now - last < PROGRESS_MS) return;
        last = now;
        send({ type: "progress", bytes, total });
      },
    });
    send({ type: "loaded", report: { ...report, separators: store.separators() } });
  } catch (error) {
    send({ type: "failed", failure: error instanceof ParseError ? error.reason : "unreachable" });
  }
}

async function openTree(id: number, source: Source) {
  try {
    const { stream } = await openSource(source);
    store.openTree(await new Response(stream).text());
    send({ type: "answer", id, value: undefined });
  } catch (error) {
    send({ type: "answer", id, value: error instanceof TreeError ? error.failure : "unreachable" });
  }
}

scope.onmessage = ({ data }: MessageEvent<ToWorker>) => {
  if (data.type === "load") {
    void load(data.source);
    return;
  }
  if (data.type === "tree") {
    void openTree(data.id, data.source);
    return;
  }
  try {
    const answer = store[data.question] as (...args: unknown[]) => unknown;
    send({ type: "answer", id: data.id, value: answer.apply(store, data.args) });
  } catch (error) {
    send({ type: "error", id: data.id, message: (error as Error).message });
  }
};
