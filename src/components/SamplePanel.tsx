import type { Expectation, Sample, SampleStatus } from "../engine/types";
import { nextId } from "../state/store";

interface Props {
  samples: Sample[];
  statuses: Map<string, SampleStatus>;
  onChange: (samples: Sample[]) => void;
}

const EXPECT_LABEL: Record<Expectation, string> = {
  pass: "通过",
  fail: "失败",
  boundary: "边界",
};

const OUTCOME_LABEL: Record<string, string> = {
  pass: "通过",
  fail: "失败",
  boundary: "边界",
};

export function SamplePanel({ samples, statuses, onChange }: Props) {
  const patch = (id: string, p: Partial<Sample>) =>
    onChange(samples.map((s) => (s.id === id ? { ...s, ...p } : s)));
  const remove = (id: string) => onChange(samples.filter((s) => s.id !== id));
  const add = () =>
    onChange([
      ...samples,
      {
        id: nextId("s"),
        name: `样例${samples.length + 1}`,
        data: "{}",
        expectation: "pass",
      },
    ]);

  return (
    <section className="panel">
      <div className="panel-header">
        <h2>样例</h2>
        <button onClick={add}>+ 新增样例</button>
      </div>
      <p className="hint">
        数据为 JSON 对象，键即表达式中的字段名；期望与实际一致即为“符合”。
      </p>
      <table className="sample-table">
        <thead>
          <tr>
            <th>名称</th>
            <th>数据 (JSON)</th>
            <th>期望</th>
            <th>实际</th>
            <th>状态</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {samples.map((s) => {
            const st = statuses.get(s.id);
            return (
              <tr key={s.id} className={st ? `row-${st.kind}` : ""}>
                <td>
                  <input
                    value={s.name}
                    onChange={(e) => patch(s.id, { name: e.target.value })}
                  />
                </td>
                <td>
                  <textarea
                    rows={1}
                    spellCheck={false}
                    value={s.data}
                    onChange={(e) => patch(s.id, { data: e.target.value })}
                  />
                </td>
                <td>
                  <select
                    value={s.expectation}
                    onChange={(e) =>
                      patch(s.id, { expectation: e.target.value as Expectation })
                    }
                  >
                    {(Object.keys(EXPECT_LABEL) as Expectation[]).map((k) => (
                      <option key={k} value={k}>
                        {EXPECT_LABEL[k]}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  {st?.kind === "error" ? (
                    <span className="badge error" title={st.message}>
                      错误
                    </span>
                  ) : st ? (
                    <span className={`badge outcome-${st.outcome}`}>
                      {OUTCOME_LABEL[st.outcome]}
                    </span>
                  ) : (
                    "-"
                  )}
                </td>
                <td>
                  {st?.kind === "match" && <span className="badge ok">符合</span>}
                  {st?.kind === "mismatch" && (
                    <span className="badge bad">不符</span>
                  )}
                  {st?.kind === "error" && (
                    <span className="badge error" title={st.message}>
                      {st.message}
                    </span>
                  )}
                </td>
                <td>
                  <button className="danger" onClick={() => remove(s.id)}>
                    删除
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
