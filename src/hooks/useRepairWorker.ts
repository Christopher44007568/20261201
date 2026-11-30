import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AppSnapshot,
  RuleCounts,
  WorkerEvent,
  WorkerRequest,
  WorkerPayload,
} from '../types';

export type WorkerProgress = Extract<WorkerEvent, { type: 'progress' }>;

interface PendingRequest {
  resolve: (event: WorkerEvent) => void;
  reject: (error: Error) => void;
}

export interface RpcResponse {
  snapshot: AppSnapshot;
  notice?: string;
}

export function useRepairWorker(onSnapshot: (snapshot: AppSnapshot) => void) {
  const workerRef = useRef<Worker | null>(null);
  const pendingRef = useRef(new Map<number, PendingRequest>());
  const nextId = useRef(1);
  const snapshotHandler = useRef(onSnapshot);
  const [progress, setProgress] = useState<WorkerProgress | null>(null);
  const [workerError, setWorkerError] = useState<string | null>(null);
  snapshotHandler.current = onSnapshot;

  useEffect(() => {
    const worker = new Worker(new URL('../worker/data.worker.ts', import.meta.url), {
      type: 'module',
    });
    workerRef.current = worker;
    worker.onmessage = (message: MessageEvent<WorkerEvent>) => {
      const event = message.data;
      if (event.type === 'progress') {
        setProgress(event);
        return;
      }
      if (event.type === 'error') {
        setWorkerError(event.message);
      }
      const pending = pendingRef.current.get(event.id);
      if (!pending) return;
      pendingRef.current.delete(event.id);
      if (event.type === 'error') {
        pending.reject(new Error(event.message));
      } else {
        pending.resolve(event);
      }
    };
    worker.onerror = (event) => {
      setWorkerError(event.message || '数据 Worker 异常终止');
    };
    return () => {
      worker.terminate();
      workerRef.current = null;
      for (const pending of pendingRef.current.values()) {
        pending.reject(new Error('Worker 已终止'));
      }
      pendingRef.current.clear();
    };
  }, []);

  const send = useCallback(
    (request: WorkerPayload): Promise<WorkerEvent> => {
      const worker = workerRef.current;
      if (!worker) return Promise.reject(new Error('数据 Worker 尚未就绪'));
      const id = nextId.current++;
      return new Promise((resolve, reject) => {
        pendingRef.current.set(id, { resolve, reject });
        worker.postMessage({ ...request, id } as WorkerRequest);
      });
    },
    [],
  );

  const requestSnapshot = useCallback(
    async (request: WorkerPayload): Promise<RpcResponse> => {
      const event = await send(request);
      if (event.type !== 'response') throw new Error('Worker 返回了非预期响应');
      snapshotHandler.current(event.snapshot);
      return { snapshot: event.snapshot, notice: event.notice };
    },
    [send],
  );

  const fingerprint = useCallback(async (): Promise<{
    fingerprint: string;
    ruleCounts: RuleCounts;
    readingCount: number;
  }> => {
    const event = await send({ type: 'fingerprint' });
    if (event.type !== 'fingerprint') throw new Error('无法读取数据指纹');
    return {
      fingerprint: event.fingerprint,
      ruleCounts: event.ruleCounts,
      readingCount: event.readingCount,
    };
  }, [send]);

  return {
    requestSnapshot,
    fingerprint,
    progress,
    workerError,
    clearWorkerError: () => setWorkerError(null),
  };
}
