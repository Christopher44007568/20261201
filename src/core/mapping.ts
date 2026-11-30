import type {
  BusinessRecord,
  DivisionRecord,
  ManualDecision,
  MappingCandidate,
  MappingEvidence,
  MappingResult,
  TransitionEdge,
} from './types';
import { normalizeCode, normalizeName } from './name-normalize';

export interface EngineInput {
  current: DivisionRecord[];
  edges: TransitionEdge[];
  decisions: Map<string, ManualDecision>;
}

/** 对全部业务记录执行归一，纯函数、无副作用 */
export function mapBusinessRecords(
  records: BusinessRecord[],
  input: EngineInput,
): MappingResult[] {
  const currentByCode = new Map(input.current.map((record) => [record.code, record]));
  const nameIndex = buildNameIndex(input.current);
  const adjacency = buildAdjacency(input.edges);

  return records.map((record) =>
    mapOne(record, currentByCode, nameIndex, adjacency, input.decisions),
  );
}

function mapOne(
  record: BusinessRecord,
  currentByCode: Map<string, DivisionRecord>,
  nameIndex: Map<string, DivisionRecord[]>,
  adjacency: Map<string, TransitionEdge[]>,
  decisions: Map<string, ManualDecision>,
): MappingResult {
  const code = normalizeCode(record.originalCode);
  const decision = decisions.get(code);
  if (decision) {
    return {
      rowIndex: record.rowIndex,
      originalCode: record.originalCode,
      name: record.name,
      finalCode: decision.finalCode,
      finalName: decision.finalName,
      status: 'manual',
      evidence: [
        {
          kind: 'manual',
          oldCode: code,
          newCode: decision.finalCode,
          detail: `人工决定：${code} → ${decision.finalCode}（${decision.finalName}）${decision.note ? `。备注：${decision.note}` : ''}`,
        },
      ],
      candidates: [],
    };
  }

  // 规则一：原代码即现行代码
  if (code && currentByCode.has(code)) {
    const current = currentByCode.get(code)!;
    return {
      rowIndex: record.rowIndex,
      originalCode: record.originalCode,
      name: record.name,
      finalCode: current.code,
      finalName: current.name,
      status: 'current',
      evidence: [
        {
          kind: 'current-match',
          newCode: current.code,
          newName: current.name,
          detail: `原代码 ${code} 存在于现行代码表，对应「${current.name}」，无需转换`,
        },
      ],
      candidates: [],
    };
  }

  // 规则二：沿变更链追溯
  const chain = traceChain(code, adjacency, currentByCode);
  if (chain.terminal.length === 1 && !chain.hasSplit) {
    const terminalCode = chain.terminal[0];
    const terminal = currentByCode.get(terminalCode);
    return {
      rowIndex: record.rowIndex,
      originalCode: record.originalCode,
      name: record.name,
      finalCode: terminalCode,
      finalName: terminal?.name ?? '',
      status: 'mapped',
      evidence: chain.evidence,
      candidates: [],
    };
  }

  // 拆分事件（一拆多，或链上存在 split 边）一律要求人工确认，不做名称兜底
  if (chain.hasSplit) {
    const nameFallback = record.name ? matchByName(record, currentByCode, nameIndex, []) : [];
    const candidates: MappingCandidate[] = chain.terminal.length
      ? chain.terminal.map((terminalCode) => {
          const current = currentByCode.get(terminalCode);
          return {
            code: terminalCode,
            name: current?.name ?? '',
            parentCode: current?.parentCode ?? '',
            score: 0.5,
            rationale: '拆分事件后继代码，需人工确认业务归属',
            evidence: chain.evidence,
          };
        })
      : nameFallback.map((candidate) => ({
          ...candidate,
          score: 0.4,
          rationale: `拆分后继未进入现行表，按业务名称兜底：${candidate.rationale}`,
        }));
    return {
      rowIndex: record.rowIndex,
      originalCode: record.originalCode,
      name: record.name,
      finalCode: '',
      finalName: '',
      status: 'ambiguous',
      evidence: chain.evidence,
      candidates,
    };
  }

  // 规则三：按名称在现行表中匹配（同名多代码即歧义）
  const nameCandidates = matchByName(record, currentByCode, nameIndex, chain.evidence);
  if (nameCandidates.length === 1) {
    const candidate = nameCandidates[0];
    return {
      rowIndex: record.rowIndex,
      originalCode: record.originalCode,
      name: record.name,
      finalCode: candidate.code,
      finalName: candidate.name,
      status: 'mapped',
      evidence: candidate.evidence,
      candidates: [],
    };
  }
  if (nameCandidates.length > 1) {
    return {
      rowIndex: record.rowIndex,
      originalCode: record.originalCode,
      name: record.name,
      finalCode: '',
      finalName: '',
      status: 'ambiguous',
      evidence: chain.evidence,
      candidates: nameCandidates,
    };
  }

  return {
    rowIndex: record.rowIndex,
    originalCode: record.originalCode,
    name: record.name,
    finalCode: '',
    finalName: '',
    status: 'unresolved',
    evidence: chain.evidence.length
      ? chain.evidence
      : [{ kind: 'none', detail: `原代码 ${code || '（空）'} 在现行表与历史事件中均无匹配依据` }],
    candidates: [],
  };
}

interface ChainTrace {
  terminal: string[];
  evidence: MappingEvidence[];
  hasSplit: boolean;
}

function traceChain(
  start: string,
  adjacency: Map<string, TransitionEdge[]>,
  currentByCode: Map<string, DivisionRecord>,
): ChainTrace {
  const evidence: MappingEvidence[] = [];
  if (!start) return { terminal: [], evidence, hasSplit: false };
  const visited = new Set<string>();
  let frontier = [start];
  let hasSplit = false;
  while (frontier.length) {
    const nextFrontier: string[] = [];
    for (const node of frontier) {
      if (visited.has(node)) continue;
      visited.add(node);
      const edges = adjacency.get(node);
      if (!edges) continue;
      for (const edge of edges) {
        if (edge.type === 'split') hasSplit = true;
        evidence.push(edgeToEvidence(edge));
        nextFrontier.push(edge.to);
      }
    }
    frontier = nextFrontier;
  }
  const terminal = [...visited].filter((node) => node !== start && currentByCode.has(node));
  const uniqueTerminal = [...new Set(terminal)];
  return { terminal: uniqueTerminal, evidence, hasSplit };
}

function edgeToEvidence(edge: TransitionEdge): MappingEvidence {
  return {
    kind: 'event',
    year: edge.year,
    oldCode: edge.from,
    newCode: edge.to,
    oldName: edge.oldName,
    newName: edge.newName,
    eventType: edge.type,
    reason: edge.reason,
    source: edge.source,
    detail: `${edge.year} 年${typeLabel(edge.type)}：${edge.oldName || edge.from}(${edge.from}) → ${edge.newName || edge.to}(${edge.to})`,
  };
}

function typeLabel(type: TransitionEdge['type']): string {
  const labels: Record<TransitionEdge['type'], string> = {
    rename: '代码改名',
    recode: '代码变更',
    restructure: '撤县设区/建制调整',
    split: '拆分',
    merge: '合并',
    move: '上下级关系变化',
    abolish: '废止',
    establish: '新设',
  };
  return labels[type];
}

function buildNameIndex(
  current: DivisionRecord[],
): Map<string, DivisionRecord[]> {
  const index = new Map<string, DivisionRecord[]>();
  for (const record of current) {
    const core = normalizeName(record.name);
    const bucket = index.get(core);
    if (bucket) bucket.push(record);
    else index.set(core, [record]);
  }
  return index;
}

function buildAdjacency(
  edges: TransitionEdge[],
): Map<string, TransitionEdge[]> {
  const map = new Map<string, TransitionEdge[]>();
  for (const edge of edges) {
    const bucket = map.get(edge.from);
    if (bucket) bucket.push(edge);
    else map.set(edge.from, [edge]);
  }
  return map;
}

function matchByName(
  record: BusinessRecord,
  currentByCode: Map<string, DivisionRecord>,
  nameIndex: Map<string, DivisionRecord[]>,
  chainEvidence: MappingEvidence[],
): MappingCandidate[] {
  const core = normalizeName(record.name);
  if (!core) return [];
  const exact = currentByCode.size
    ? [...currentByCode.values()].filter((item) => item.name === record.name)
    : [];
  const fuzzy = nameIndex.get(core) ?? [];
  const pool = new Map<string, DivisionRecord>();
  for (const item of [...exact, ...fuzzy]) pool.set(item.code, item);
  const parent = normalizeCode(record.parentCode);
  if (parent) {
    const narrowed = [...pool.values()].filter((item) => item.parentCode === parent);
    if (narrowed.length > 0) {
      pool.clear();
      narrowed.forEach((item) => pool.set(item.code, item));
    }
  }

  return [...pool.values()].map((item) => {
    let score = 0.6;
    const rationale: string[] = [];
    if (item.name === record.name) {
      score += 0.2;
      rationale.push('名称完全一致');
    } else {
      rationale.push(`核心地名一致（${record.name}→${item.name}）`);
    }
    if (parent && item.parentCode === parent) {
      score += 0.2;
      rationale.push(`上级代码 ${item.parentCode} 与业务记录一致`);
    }
    const evidence: MappingEvidence[] = [
      ...chainEvidence,
      {
        kind: 'name-match',
        newCode: item.code,
        newName: item.name,
        detail: `按名称「${record.name}」匹配到现行区划「${item.name}」(${item.code})，上级 ${item.parentCode || '空'}`,
      },
    ];
    return {
      code: item.code,
      name: item.name,
      parentCode: item.parentCode,
      score,
      rationale: rationale.join('；'),
      evidence,
    };
  });
}
