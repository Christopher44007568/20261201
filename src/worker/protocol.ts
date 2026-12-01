import type {
  Checkpoint,
  DetectorState,
  ProgressInfo,
  RepairRecord,
} from '../core/types';

export type DataSource =
  | { kind: 'synthetic'; totalLines: number; seed: number }
  | { kind: 'file'; name: string; size: number };

/** 主线程 -> Worker */
export type WorkerRequest =
  | {
      type: 'start';
      sessionId: string;
      source: DataSource;
      /** 从某行恢复（synthetic 直接按行号重建；file 由主线程按字节偏移切片喂入） */
      resumeFromLine: number;
      resumeState: DetectorState | null;
      /** 文件模式下用于回退的字节偏移（synthetic 忽略） */
      resumeBytes: number;
      /** 文件模式：主线程把 Blob 切片转移给 Worker */
      fileBlob?: Blob;
    }
  | { type: 'fileChunk'; sessionId: string; text: string }
  | { type: 'fileEnd'; sessionId: string }
  | { type: 'cancel'; sessionId: string }
  | { type: 'checkpoint'; sessionId: string; label: string; repairsApplied: number }
  | {
      type: 'repair';
      sessionId: string;
      repair:
        | { kind: 'placeholder'; seq: number }
        | { kind: 'reorder'; startSeq: number; orderedSeqs: number[] };
    };

/** Worker -> 主线程 */
export type WorkerResponse =
  | { type: 'progress'; sessionId: string; progress: ProgressInfo }
  | {
      type: 'checkpoint';
      sessionId: string;
      checkpoint: Checkpoint;
    }
  | { type: 'repair'; sessionId: string; record: RepairRecord }
  | {
      type: 'done';
      sessionId: string;
      state: DetectorState;
      samples: DetectorState['samples'];
      overflow: DetectorState['sampleOverflow'];
    }
  | { type: 'canceled'; sessionId: string; state: DetectorState }
  | { type: 'error'; sessionId: string; message: string };
