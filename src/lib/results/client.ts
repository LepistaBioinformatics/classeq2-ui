import type { Ask, FromWorker, LoadedReport, LoadFailure, OpenTree, Source, ToWorker } from "./protocol";

export class LoadError extends Error {
  constructor(readonly failure: LoadFailure) {
    super(failure);
  }
}

/** A result held by a worker. One client holds one result. */
export class ResultClient {
  private readonly worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  private readonly pending = new Map<number, { resolve: (value: never) => void; reject: (error: Error) => void }>();
  private nextId = 0;

  load(source: Source, onProgress: (bytes: number, total?: number) => void): Promise<LoadedReport> {
    return new Promise((resolve, reject) => {
      this.worker.onerror = () => reject(new LoadError("unreachable"));
      this.worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
        if (data.type === "progress") onProgress(data.bytes, data.total);
        else if (data.type === "loaded") resolve(data.report);
        else if (data.type === "failed") reject(new LoadError(data.failure));
        else {
          const waiting = this.pending.get(data.id);
          this.pending.delete(data.id);
          if (data.type === "answer") waiting?.resolve(data.value as never);
          else waiting?.reject(new Error(data.message));
        }
      };
      this.send({ type: "load", source });
    });
  }

  ask: Ask = (question, ...args) => this.request((id) => ({ type: "ask", id, question, args }));

  openTree: OpenTree = (source) => this.request((id) => ({ type: "tree", id, source }));

  private request<T>(message: (id: number) => ToWorker): Promise<T> {
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      this.pending.set(id, { resolve, reject });
      this.send(message(id));
    });
  }

  /** Ends the worker, also in the middle of a load, and frees the records. */
  dispose(): void {
    this.worker.terminate();
    this.pending.clear();
  }

  private send(message: ToWorker) {
    this.worker.postMessage(message);
  }
}
