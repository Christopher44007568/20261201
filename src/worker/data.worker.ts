/// <reference lib="webworker" />

import type { WorkerEvent, WorkerRequest } from '../types';
import { RepairEngine } from './engine';

const scope = self as unknown as DedicatedWorkerGlobalScope;

function emit(event: WorkerEvent): void {
  scope.postMessage(event);
}

const engine = new RepairEngine((event) => emit({ type: 'progress', ...event }));

scope.onmessage = async (message: MessageEvent<WorkerRequest>) => {
  const request = message.data;
  try {
    switch (request.type) {
      case 'import': {
        await engine.importFiles(request.csv, request.calibration);
        emit({ type: 'response', id: request.id, snapshot: engine.snapshot(0) });
        break;
      }
      case 'demo': {
        await engine.importSynthetic(request.sizeMb);
        emit({
          type: 'response',
          id: request.id,
          snapshot: engine.snapshot(0),
          notice: `已生成并导入约 ${request.sizeMb}MB 合成观测数据`,
        });
        break;
      }
      case 'sample': {
        await engine.loadDemoFiles();
        emit({ type: 'response', id: request.id, snapshot: engine.snapshot(0) });
        break;
      }
      case 'query': {
        emit({
          type: 'response',
          id: request.id,
          snapshot: engine.query(request.filter, request.page),
        });
        break;
      }
      case 'update-record': {
        emit({
          type: 'response',
          id: request.id,
          snapshot: engine.updateRecord(request.update),
          notice: '逐条修复已记为可撤销事务',
        });
        break;
      }
      case 'bulk': {
        emit({
          type: 'response',
          id: request.id,
          snapshot: engine.applyBulk(request.request),
        });
        break;
      }
      case 'undo': {
        emit({
          type: 'response',
          id: request.id,
          snapshot: engine.undo(),
          notice: '已撤销上一个事务',
        });
        break;
      }
      case 'redo': {
        emit({
          type: 'response',
          id: request.id,
          snapshot: engine.redo(),
          notice: '已恢复下一个事务',
        });
        break;
      }
      case 'reset': {
        engine.reset();
        emit({ type: 'response', id: request.id, snapshot: engine.snapshot(0) });
        break;
      }
      case 'fingerprint': {
        emit({ type: 'fingerprint', id: request.id, ...engine.currentFingerprint() });
        break;
      }
      default:
        break;
    }
  } catch (error) {
    emit({
      type: 'error',
      id: request.id,
      message: error instanceof Error ? error.message : String(error),
      detail: error instanceof Error ? error.stack : undefined,
    });
  }
};
