import type { Rule } from "../engine/types";
import type { BranchCoverage, RuleIssue } from "../engine/run";
import { nextId } from "../state/store";

interface Props {
  rules: Rule[];
  issues: RuleIssue[];
  coverage: BranchCoverage[];
  targetRule: string;
  onChange: (rules: Rule[]) => void;
  onSetTarget: (name: string) => void;
}

export function RulePanel(props: Props) {
  const { rules, issues, coverage, targetRule, onChange, onSetTarget } = props;

  const patchRule = (id: string, patch: Partial<Rule>) => {
    const before = rules.find((r) => r.id === id);
    onChange(rules.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    if (
      patch.name !== undefined &&
      before &&
      before.name === targetRule &&
      patch.name !== before.name
    ) {
      onSetTarget(patch.name);
    }
  };

  const removeRule = (id: string) => onChange(rules.filter((r) => r.id !== id));

  const addRule = () => {
    let n = rules.length + 1;
    let name = `规则${n}`;
    while (rules.some((r) => r.name === name)) name = `规则${++n}`;
    onChange([...rules, { id: nextId("r"), name, expression: "" }]);
  };

  return (
    <section className="panel">
      <div className="panel-header">
        <h2>规则</h2>
        <button onClick={addRule}>+ 新增规则</button>
      </div>
      <p className="hint">
        表达式中可用字段名、数字、字符串、比较/逻辑运算符、三元
        <code>条件 ? A : B</code>，以及 <code>@规则名</code> 引用其他规则。
      </p>
      {rules.map((rule) => {
        const ruleIssues = issues.filter((i) => i.ruleId === rule.id);
        const cov = coverage.filter((c) => c.ruleId === rule.id);
        const isTarget = rule.name === targetRule;
        return (
          <div
            key={rule.id}
            className={
              "rule-card" +
              (ruleIssues.some((i) => i.cyclic) ? " rule-cyclic" : "") +
              (ruleIssues.some((i) => !i.cyclic) ? " rule-invalid" : "")
            }
          >
            <div className="rule-head">
              <input
                className="rule-name"
                value={rule.name}
                onChange={(e) => patchRule(rule.id, { name: e.target.value.trim() })}
                placeholder="规则名"
              />
              <label className="target-toggle">
                <input
                  type="radio"
                  name="target-rule"
                  checked={isTarget}
                  onChange={() => onSetTarget(rule.name)}
                />
                目标
              </label>
              <button className="danger" onClick={() => removeRule(rule.id)}>
                删除
              </button>
            </div>
            <textarea
              className="rule-expr"
              rows={2}
              value={rule.expression}
              spellCheck={false}
              onChange={(e) => patchRule(rule.id, { expression: e.target.value })}
              placeholder={'例如：age >= 18 and @其他规则 ? "是" : "否"'}
            />
            {ruleIssues.map((i, idx) => (
              <div key={idx} className={i.cyclic ? "issue issue-cycle" : "issue"}>
                {i.cyclic ? "⛔ " : "⚠ "}
                {i.message}
              </div>
            ))}
            {cov.length > 0 && (
              <div className="cov-chips">
                {cov.map((c) => (
                  <span key={c.condId} className="cov-group">
                    <span className="cov-label">{c.label}</span>
                    <span className={c.thenCount > 0 ? "chip ok" : "chip miss"}>
                      成立 ×{c.thenCount}
                    </span>
                    <span className={c.elseCount > 0 ? "chip ok" : "chip miss"}>
                      不成立 ×{c.elseCount}
                    </span>
                  </span>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}
