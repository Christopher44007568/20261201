import { writable, derived, get } from 'svelte/store';
import { AdvisorEngine } from '../engine/engine';
import { AdoptionManager, type AdoptRequest } from '../engine/adoptions';
import { sampleRecords, sampleRules } from '../data/sampleData';
import { parseCsv } from '../data/csv';
import type {
  Adoption,
  AuditReport,
  Candidate,
  DataRecord,
  GroupRule,
  RecordAssessment
} from '../engine/types';

interface AdvisorState {
  engine: AdvisorEngine;
  manager: AdoptionManager;
  records: DataRecord[];
  assessments: Record<string, RecordAssessment>;
  rules: Record<string, GroupRule>;
  stats: ReturnType<AdvisorEngine['getAllStats']>;
  adoptedIds: string[];
  adoptions: Adoption[];
  auditReport: AuditReport | null;
  lastAffectedIds: string[];
  lastChangedGroup: string | null;
  notice: string;
}

function snapshot(
  engine: AdvisorEngine,
  manager: AdoptionManager,
  notice: string,
  affectedIds: string[] = [],
  changedGroup: string | null = null
): AdvisorState {
  const assessments: Record<string, RecordAssessment> = {};
  for (const assessment of engine.getAllAssessments()) {
    assessments[assessment.recordId] = assessment;
  }
  return {
    engine,
    manager,
    records: engine.getRecords(),
    assessments,
    rules: engine.getAllRules(),
    stats: engine.getAllStats(),
    adoptedIds: [...manager.getAdoptedRecordIds()],
    adoptions: manager.getAdoptions(),
    auditReport: null,
    lastAffectedIds: affectedIds,
    lastChangedGroup: changedGroup,
    notice
  };
}

function createStore() {
  const engine = new AdvisorEngine(sampleRecords, sampleRules);
  const manager = new AdoptionManager(engine.getRecords());
  const { subscribe, set } = writable<AdvisorState>(
    snapshot(engine, manager, '已载入内置示例数据，全部记录完成初始评估')
  );

  function refresh(notice: string, affectedIds: string[] = [], changedGroup: string | null = null) {
    set(snapshot(engine, manager, notice, affectedIds, changedGroup));
  }

  return {
    subscribe,

    updateGroupRule(group: string, rule: GroupRule) {
      const affected = engine.updateGroupRule(group, rule);
      refresh(
        `「${group}」阈值已更新，仅重算该组 ${affected.length} 条记录，其它组未重算`,
        affected,
        group
      );
    },

    adoptSelected(selections: Map<string, Candidate>) {
      const requests: AdoptRequest[] = [...selections.entries()].map(([recordId, candidate]) => ({
        recordId,
        candidate
      }));
      if (requests.length === 0) {
        refresh('没有可采纳的候选，请先在表格中选择动作');
        return;
      }
      const assessmentMap = new Map(
        engine.getAllAssessments().map((assessment) => [assessment.recordId, assessment])
      );
      const { applied, adoptions } = manager.adoptBatch(requests, assessmentMap);
      const affectedIds = engine.invalidateRecords(applied.map((item) => item.record.id));
      refresh(
        `批量采纳完成：成功 ${adoptions.length} 条，已重算 ${affectedIds.length} 条受影响记录`,
        affectedIds
      );
    },

    rollbackBatch(batchId: string) {
      const restored = manager.rollbackBatch(batchId);
      const affectedIds = engine.invalidateRecords(restored.map((item) => item.record.id));
      refresh(
        `批次 ${batchId} 已一次回滚 ${restored.length} 条记录，原值与原状态已恢复`,
        affectedIds
      );
    },

    runAudit() {
      const assessmentMap = new Map(
        engine.getAllAssessments().map((assessment) => [assessment.recordId, assessment])
      );
      const report = manager.audit(assessmentMap);
      const current = get(advisorStore);
      set({ ...current, auditReport: report, notice: `审计完成：${report.adoptedCount} 条采纳，${report.ok ? '全部一致' : '存在不一致项'}` });
    },

    importCsv(text: string) {
      const parsed = parseCsv(text);
      const newEngine = new AdvisorEngine(parsed);
      const newManager = new AdoptionManager(newEngine.getRecords());
      set(snapshot(newEngine, newManager, `CSV 导入完成：${parsed.length} 条记录，已完成全量评估`));
    },

    resetSample() {
      const newEngine = new AdvisorEngine(sampleRecords, sampleRules);
      const newManager = new AdoptionManager(newEngine.getRecords());
      set(snapshot(newEngine, newManager, '已重置为内置示例数据'));
    }
  };
}

export const advisorStore = createStore();

export const conflictCount = derived(advisorStore, ($state) =>
  Object.values($state.assessments).filter((assessment) => assessment.hasConflict).length
);

export const groups = derived(advisorStore, ($state) => Object.keys($state.rules).sort());
