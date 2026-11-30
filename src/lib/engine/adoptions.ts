import type {
  ActionKind,
  Adoption,
  AuditReport,
  Candidate,
  DataRecord,
  Evidence,
  RecordAssessment,
  RecordStatus
} from './types';

export interface AdoptRequest {
  recordId: string;
  candidate: Candidate;
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  }
  if (value !== null && typeof value === 'object') {
    const entries = Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableStringify((value as Record<string, unknown>)[key])}`);
    return `{${entries.join(',')}}`;
  }
  return JSON.stringify(value);
}

/** 证据指纹：对证据链做稳定序列化哈希，审计时比对采纳时与当前引擎输出。 */
export function evidenceFingerprint(evidences: Evidence[]): string {
  const payload = stableStringify(evidences);
  let hash = 0x811c9dc5;
  for (let i = 0; i < payload.length; i += 1) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function sameValue(a: number | null, b: number | null): boolean {
  if (a === null || b === null) return a === b;
  return Number.isNaN(a) && Number.isNaN(b) ? true : a === b;
}

export interface AppliedRecord {
  record: DataRecord;
  previousValue: number | null;
  previousStatus: RecordStatus;
}

/**
 * 采纳管理器：所有写入均为本地内存操作。
 * 一次批量采纳生成同一个 batchId，回滚以批次为单位一次完成。
 */
export class AdoptionManager {
  private records: DataRecord[];
  private adoptions: Adoption[] = [];
  private batchSeq = 0;

  constructor(records: DataRecord[]) {
    this.records = records;
  }

  getRecords(): DataRecord[] {
    return this.records.map((record) => ({ ...record }));
  }

  getAdoptions(): Adoption[] {
    return [...this.adoptions];
  }

  getAdoptedRecordIds(): Set<string> {
    return new Set(this.adoptions.map((adoption) => adoption.recordId));
  }

  getBatches(): { batchId: string; adoptedAt: number; count: number }[] {
    const map = new Map<string, { batchId: string; adoptedAt: number; count: number }>();
    for (const adoption of this.adoptions) {
      const current = map.get(adoption.batchId);
      if (current) current.count += 1;
      else map.set(adoption.batchId, { batchId: adoption.batchId, adoptedAt: adoption.adoptedAt, count: 1 });
    }
    return [...map.values()].sort((a, b) => b.adoptedAt - a.adoptedAt);
  }

  /**
   * 批量采纳。返回实际应用的记录变更与采纳快照；
   * 已采纳过的记录默认拒绝重复采纳，避免证据链与原值丢失。
   */
  adoptBatch(
    requests: AdoptRequest[],
    assessments: Map<string, RecordAssessment>,
    now = Date.now()
  ): { applied: AppliedRecord[]; adoptions: Adoption[] } {
    const alreadyAdopted = this.getAdoptedRecordIds();
    const batchId = `batch-${now.toString(36)}-${(this.batchSeq += 1)}`;
    const applied: AppliedRecord[] = [];
    const created: Adoption[] = [];

    for (const request of requests) {
      const record = this.records.find((item) => item.id === request.recordId);
      const assessment = assessments.get(request.recordId);
      if (!record || !assessment) continue;
      if (alreadyAdopted.has(record.id)) continue;
      const isManualDecision =
        request.candidate.action === 'exclude' || request.candidate.action === 'keep';
      const candidateExists =
        isManualDecision ||
        assessment.candidates.some(
          (candidate) =>
            candidate.action === request.candidate.action &&
            sameValue(candidate.suggestedValue, request.candidate.suggestedValue)
        );
      if (!candidateExists) continue;

      const previousValue = record.value;
      const previousStatus = record.status;
      const adoption: Adoption = {
        id: `adoption-${record.id}-${now.toString(36)}`,
        recordId: record.id,
        group: record.group,
        originalValue: previousValue,
        originalStatus: previousStatus,
        action: request.candidate.action,
        suggestedValue: request.candidate.suggestedValue,
        evidenceSnapshot: structuredClone(assessment.evidences),
        adoptedAt: now,
        batchId
      };

      if (request.candidate.action === 'exclude') {
        record.status = 'excluded';
      } else if (request.candidate.action !== 'keep') {
        record.value = request.candidate.suggestedValue;
      }
      applied.push({ record: { ...record }, previousValue, previousStatus: previousStatus });
      created.push(adoption);
      this.adoptions.push(adoption);
      alreadyAdopted.add(record.id);
    }
    return { applied, adoptions: created };
  }

  /** 整批一次回滚：按批次恢复原值与原状态，并移除该批次快照。 */
  rollbackBatch(batchId: string): AppliedRecord[] {
    const batchAdoptions = this.adoptions.filter((adoption) => adoption.batchId === batchId);
    const restored: AppliedRecord[] = [];
    for (const adoption of batchAdoptions) {
      const record = this.records.find((item) => item.id === adoption.recordId);
      if (!record) continue;
      const previousValue = record.value;
      const previousStatus = record.status;
      record.value = adoption.originalValue;
      record.status = adoption.originalStatus;
      restored.push({ record: { ...record }, previousValue, previousStatus });
    }
    this.adoptions = this.adoptions.filter((adoption) => adoption.batchId !== batchId);
    return restored;
  }

  /**
   * 审计核验：采纳数量、原值/建议值、动作合法性、证据链指纹、
   * 冲突记录的候选一致性，逐项核对并返回明细。
   */
  audit(
    assessments: Map<string, RecordAssessment>,
    expectedCount?: number
  ): AuditReport {
    const entries = this.adoptions.map((adoption) => {
      const problems: string[] = [];
      const record = this.records.find((item) => item.id === adoption.recordId);
      const assessment = assessments.get(adoption.recordId);

      if (!record) {
        problems.push('采纳对应的记录已不存在');
      }
      if (!assessment) {
        problems.push('缺少当前引擎评估结果');
      }
      if (record && adoption.action === 'exclude' && record.status !== 'excluded') {
        problems.push('排除动作未生效：记录状态不是 excluded');
      }
      if (
        record &&
        adoption.action !== 'exclude' &&
        adoption.action !== 'keep' &&
        !sameValue(record.value, adoption.suggestedValue)
      ) {
        problems.push(
          `当前值 ${record.value} 与建议值 ${adoption.suggestedValue} 不一致`
        );
      }
      if (
        record &&
        adoption.action === 'keep' &&
        !sameValue(record.value, adoption.originalValue)
      ) {
        problems.push('保持动作后原值发生了变化');
      }
      if (assessment) {
        const candidateMatch = assessment.candidates.some(
          (candidate) =>
            candidate.action === adoption.action &&
            sameValue(candidate.suggestedValue, adoption.suggestedValue)
        );
        if (!candidateMatch) {
          problems.push('采纳的动作/建议值已不在当前候选列表中（阈值变更导致建议漂移）');
        }
        const snapshotFingerprint = evidenceFingerprint(adoption.evidenceSnapshot);
        const currentFingerprint = evidenceFingerprint(assessment.evidences);
        if (snapshotFingerprint !== currentFingerprint) {
          problems.push(
            `证据链指纹不一致：采纳时 ${snapshotFingerprint}，当前 ${currentFingerprint}`
          );
        }
        if (assessment.hasConflict) {
          const conflictActions = new Set(
            assessment.candidates
              .filter((candidate) => candidate.action !== 'keep')
              .map((candidate) => candidate.action)
          );
          if (!conflictActions.has(adoption.action)) {
            problems.push('冲突记录的采纳动作不属于并列候选');
          }
        }
      }
      return {
        adoptionId: adoption.id,
        recordId: adoption.recordId,
        ok: problems.length === 0,
        problems
      };
    });

    if (typeof expectedCount === 'number' && this.adoptions.length !== expectedCount) {
      entries.forEach((entry) =>
        entry.problems.push(
          `采纳数量不符：期望 ${expectedCount}，实际 ${this.adoptions.length}`
        )
      );
    }
    return {
      ok: entries.every((entry) => entry.ok),
      adoptedCount: this.adoptions.length,
      entries
    };
  }
}

export function actionLabel(action: ActionKind): string {
  const labels: Record<ActionKind, string> = {
    keep: '保持',
    clip: '截断',
    interpolate: '插值',
    replace: '替换',
    exclude: '排除'
  };
  return labels[action];
}
