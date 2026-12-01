import { useState } from 'preact/hooks';
import { updateSettings, useStore } from '../lib/store';
import type { AlignSettings } from '../lib/types';

function parseList(value: string): string[] {
  return value
    .split(/[,，、\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function joinList(values: string[]): string {
  return values.join('、');
}

export function SettingsPanel() {
  const settings = useStore((state) => state.settings);
  const rounds = useStore((state) => state.rounds);
  const [draft, setDraft] = useState<AlignSettings>(settings);

  const allColumns = [...new Set(rounds.flatMap((round) => round.headers))];
  const dirty = JSON.stringify(draft) !== JSON.stringify(settings);

  return (
    <section class="panel">
      <h2>相邻轮次矛盾规则</h2>
      <p class="muted">
        规则仅作用于相邻轮次的字段对比，全部配置保存在本机浏览器。字段变化始终会被列出；
        命中以下规则的变化会额外标记为「矛盾」。
      </p>

      <div class="settings-row">
        <label for="immutable-fields">不可变字段</label>
        <div class="control">
          <input
            id="immutable-fields"
            type="text"
            value={joinList(draft.immutableFields)}
            onInput={(event) =>
              setDraft({ ...draft, immutableFields: parseList(event.currentTarget.value) })
            }
          />
          <div class="muted" style={{ fontSize: 12 }}>
            这些字段在相邻轮次间一旦变化即判为矛盾，多个字段用顿号或逗号分隔，例如：位置、规格型号
          </div>
        </div>
      </div>

      <div class="settings-row">
        <label for="status-column">状态列</label>
        <div class="control">
          <select
            id="status-column"
            value={draft.statusColumn ?? ''}
            onChange={(event) =>
              setDraft({ ...draft, statusColumn: event.currentTarget.value || null })
            }
          >
            <option value="">（不启用状态回退检测）</option>
            {allColumns.map((column) => (
              <option key={column} value={column}>
                {column}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div class="settings-row">
        <label for="terminal-statuses">终态值</label>
        <div class="control">
          <input
            id="terminal-statuses"
            type="text"
            value={joinList(draft.terminalStatuses)}
            onInput={(event) =>
              setDraft({ ...draft, terminalStatuses: parseList(event.currentTarget.value) })
            }
          />
          <div class="muted" style={{ fontSize: 12 }}>
            例如：已报废、已拆除。上一轮处于这些状态时，该设施不应再恢复使用。
          </div>
        </div>
      </div>

      <div class="settings-row">
        <label for="reverted-statuses">回退值</label>
        <div class="control">
          <input
            id="reverted-statuses"
            type="text"
            value={joinList(draft.revertedStatuses)}
            onInput={(event) =>
              setDraft({ ...draft, revertedStatuses: parseList(event.currentTarget.value) })
            }
          />
          <div class="muted" style={{ fontSize: 12 }}>
            当状态从任一终态值变为这些值（如：正常、在用）时，判定为相邻轮次矛盾。
          </div>
        </div>
      </div>

      <div class="toolbar">
        <button
          class="primary"
          disabled={!dirty}
          onClick={() => {
            updateSettings(draft);
          }}
        >
          保存规则
        </button>
        <button
          disabled={!dirty}
          onClick={() => setDraft(settings)}
        >
          放弃修改
        </button>
      </div>

      <h3>数据与隐私说明</h3>
      <ul class="muted">
        <li>应用只使用浏览器本地内存与 localStorage，不连接后端、模型 API、云存储或平台账号。</li>
        <li>CSV 解析、对齐计算、备注与规则均在当前页面内完成；刷新页面后数据仍保留，清除浏览器站点数据或点击「清空全部本地数据」即可删除。</li>
        <li>导出的 CSV 通过浏览器本地 Blob 下载，不经过网络。</li>
      </ul>
    </section>
  );
}
