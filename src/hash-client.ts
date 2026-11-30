import type { WorkerRequest, WorkerResponse } from './types';

interface PendingTask {
  resolve: (value: string) => void;
  reject: (reason: Error) => void;
}

export class HashingWorker {
  private worker: Worker | null;
  private pending = new Map<number, PendingTask>();
  private nextId = 1;
  private closed = false;

  constructor() {
    this.worker = new Worker(new URL('./hash.worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const response = event.data;
      const task = this.pending.get(response.id);
      if (!task) return;
      this.pending.delete(response.id);
      if (response.ok) task.resolve(response.digest);
      else task.reject(new Error(response.error));
    };
    this.worker.onerror = (event) => {
      const error = new Error(event.message || '哈希 Worker 异常终止');
      for (const task of this.pending.values()) task.reject(error);
      this.pending.clear();
    };
  }

  get active(): boolean {
    return this.worker !== null;
  }

  hashSample(file: File, sampleSize: number): Promise<string> {
    return this.request({ id: 0, kind: 'sample', file, sampleSize });
  }

  hashFull(file: File, bufferSize: number): Promise<string> {
    return this.request({ id: 0, kind: 'full', file, bufferSize });
  }

  private request(message: WorkerRequest): Promise<string> {
    if (!this.worker || this.closed) return Promise.reject(new Error('Worker 已释放'));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker!.postMessage({ ...message, id });
    });
  }

  terminate(): void {
    if (this.closed) return;
    this.closed = true;
    this.worker?.terminate();
    this.worker = null;
    const error = new Error('扫描已暂停');
    for (const task of this.pending.values()) task.reject(error);
    this.pending.clear();
  }
}
