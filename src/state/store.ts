import { useEffect, useMemo, useState } from "react";
import type { Rule, Sample } from "../engine/types";
import { runChallenge, type RunResult } from "../engine/run";

export interface ChallengeState {
  rules: Rule[];
  samples: Sample[];
  targetRule: string;
  /** 边界判定阈值：比较边距不超过该值即为边界样例 */
  epsilon: number;
}

const STORAGE_KEY = "rule-sample-challenge:v1";

let idCounter = 0;
export function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
}

export function seedState(): ChallengeState {
  return {
    targetRule: "main",
    epsilon: 0,
    rules: [
      {
        id: nextId("r"),
        name: "main",
        expression: "@折扣 < 1 and 库存 > 0",
      },
      {
        id: nextId("r"),
        name: "折扣",
        expression: "会员 == true ? 0.8 : (消费额 >= 500 ? 0.9 : 1)",
      },
    ],
    samples: [
      { id: nextId("s"), name: "会员小额", data: JSON.stringify({ 会员: true, 消费额: 100, 库存: 5 }), expectation: "pass" },
      { id: nextId("s"), name: "非会员大额", data: JSON.stringify({ 会员: false, 消费额: 600, 库存: 3 }), expectation: "pass" },
      { id: nextId("s"), name: "非会员小额", data: JSON.stringify({ 会员: false, 消费额: 100, 库存: 3 }), expectation: "fail" },
      { id: nextId("s"), name: "边界-刚好500", data: JSON.stringify({ 会员: false, 消费额: 500, 库存: 3 }), expectation: "boundary" },
      { id: nextId("s"), name: "边界-库存为0", data: JSON.stringify({ 会员: true, 消费额: 100, 库存: 0 }), expectation: "boundary" },
    ],
  };
}

function loadState(): ChallengeState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return seedState();
    const parsed = JSON.parse(raw) as ChallengeState;
    if (!Array.isArray(parsed.rules) || !Array.isArray(parsed.samples))
      return seedState();
    return {
      rules: parsed.rules,
      samples: parsed.samples,
      targetRule: parsed.targetRule ?? parsed.rules[0]?.name ?? "",
      epsilon: typeof parsed.epsilon === "number" ? parsed.epsilon : 0,
    };
  } catch {
    return seedState();
  }
}

export function useChallenge() {
  const [state, setState] = useState<ChallengeState>(loadState);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // 本地存储不可用时静默降级为纯内存
    }
  }, [state]);

  const result: RunResult = useMemo(
    () =>
      runChallenge(state.rules, state.samples, state.targetRule, state.epsilon),
    [state.rules, state.samples, state.targetRule, state.epsilon],
  );

  const update = (patch: Partial<ChallengeState>) =>
    setState((s) => ({ ...s, ...patch }));

  const reset = () => setState(seedState());

  const importJson = (text: string): string | null => {
    try {
      const parsed = JSON.parse(text) as ChallengeState;
      if (!Array.isArray(parsed.rules) || !Array.isArray(parsed.samples))
        return "导入内容缺少 rules 或 samples 数组";
      setState({
        rules: parsed.rules,
        samples: parsed.samples,
        targetRule: parsed.targetRule ?? parsed.rules[0]?.name ?? "",
        epsilon: typeof parsed.epsilon === "number" ? parsed.epsilon : 0,
      });
      return null;
    } catch (e) {
      return `导入失败：${e instanceof Error ? e.message : String(e)}`;
    }
  };

  const exportJson = () => JSON.stringify(state, null, 2);

  return { state, update, result, reset, importJson, exportJson };
}
