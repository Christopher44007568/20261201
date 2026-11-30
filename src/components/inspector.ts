import {
  KIND_META,
  countReferencesByTarget,
  numberTargets,
  validateDocument,
} from "../engine";
import { emit, escapeHtml } from "../dom";
import { icon as getIcon } from "../icons";
import type { StudioState } from "../store";
import type { Issue, TargetKind } from "../types";

function issueCard(issue: Issue): string {
  return `
    <div class="issue-item ${issue.severity}">
      <span class="issue-item-icon">${getIcon(issue.code === "reference-cycle" ? "cycle" : "alert", 14)}</span>
      <div class="issue-item-title">${escapeHtml(issue.title)}</div>
      <div class="issue-item-detail">${escapeHtml(issue.detail)}</div>
      ${issue.sources
        .slice(0, 2)
        .map(
          (source) => `
            <div class="issue-source">
              <span class="source-pill">${escapeHtml(source.location.sectionTitle)}</span>
              第 ${source.location.paragraphIndex + 1} 段 · 第 ${source.location.refIndex + 1} 处
            </div>`,
        )
        .join("")}
      ${
        issue.sources.length > 2
          ? `<div class="issue-source">另有 ${issue.sources.length - 2} 个源位置</div>`
          : ""
      }
    </div>`;
}

function fullIssueCard(issue: Issue): string {
  return `
    <div class="issue-item ${issue.severity}">
      <span class="issue-item-icon">${getIcon(issue.code === "reference-cycle" ? "cycle" : "alert", 14)}</span>
      <div class="issue-item-title">${escapeHtml(issue.title)}</div>
      <div class="issue-item-detail">${escapeHtml(issue.detail)}</div>
      <div class="issue-location-list">
        ${issue.sources
          .map(
            (source) => `
              <div class="issue-location">
                ${getIcon("section", 9)}
                <span>${escapeHtml(source.location.sectionTitle)} · 第 ${source.location.paragraphIndex + 1} 段 · 第 ${source.location.refIndex + 1} 处</span>
                <code>${escapeHtml(source.location.paragraphId)}</code>
                <button class="locate-link" data-goto-ref="${source.refId ?? ""}" data-goto-section="${source.location.sectionId}">定位</button>
              </div>`,
          )
          .join("")}
      </div>
    </div>`;
}

export class ReferenceInspector extends HTMLElement {
  connectedCallback(): void {
    this.addEventListener("click", (event) => {
      const target = event.target as HTMLElement;
      const action = target.closest<HTMLElement>("[data-action]");
      if (action) {
        if (action.dataset.action === "tab") {
          emit(this, "tab-change", { tab: action.dataset.tab });
        } else if (action.dataset.action === "publish") {
          emit(this, "open-publish");
        } else if (action.dataset.action === "recheck") {
          emit(this, "recheck");
        }
        return;
      }
      const gotoButton = target.closest<HTMLElement>("[data-goto-section]");
      if (gotoButton) {
        emit(this, "locate", {
          sectionId: gotoButton.dataset.gotoSection,
          refId: gotoButton.dataset.gotoRef || undefined,
        });
        return;
      }
      const deleteButton = target.closest<HTMLElement>(
        "[data-delete-secondary]",
      );
      if (deleteButton) {
        emit(this, "delete-target", {
          targetId: deleteButton.dataset.deleteSecondary,
        });
        return;
      }
      const row = target.closest<HTMLElement>("[data-goto-target]");
      if (row?.dataset.gotoTarget) {
        emit(this, "select-target", { targetId: row.dataset.gotoTarget });
      }
    });
  }

  update(state: StudioState): void {
    const report = validateDocument(state.doc);
    const numbered = numberTargets(state.doc);
    const counts = countReferencesByTarget(state.doc);
    const missing = report.issues.filter(
      (issue) => issue.code === "missing-target",
    );
    const cycles = report.issues.filter(
      (issue) => issue.code === "reference-cycle",
    );
    const stale = report.issues.filter(
      (issue) => issue.code === "stale-reference",
    );
    const syncedPercent = report.referenceCount
      ? Math.round((report.syncedCount / report.referenceCount) * 100)
      : 100;
    const score = Math.max(
      22,
      syncedPercent - report.issues.length * 7,
    );
    const statusClass = missing.length || cycles.length
      ? "risk"
      : stale.length
        ? "warn"
        : "";
    const statusText = missing.length
      ? "存在失效引用"
      : cycles.length
        ? "存在循环引用"
        : stale.length
          ? "链接待同步"
          : "引用关系健康";
    const targetKinds: Array<{
      kind: TargetKind;
      count: number;
      refs: number;
    }> = (["section", "table", "figure", "footnote"] as const).map((kind) => {
      const targets = [...numbered.values()].filter(
        (target) => target.kind === kind,
      );
      return {
        kind,
        count: targets.length,
        refs: targets.reduce(
          (sum, target) => sum + (counts.get(target.id) ?? 0),
          0,
        ),
      };
    });
    const issuePreview = report.issues.slice(0, 3);

    const health = `
      <div class="health-card">
        <div class="health-top">
          <div>
            <div class="health-eyebrow">REFERENCE INTEGRITY</div>
            <div class="health-status ${statusClass}"><span class="dot"></span>${statusText}</div>
          </div>
          <div class="score-ring" style="--score: ${score}%">
            <strong>${score}</strong><span>/100</span>
          </div>
        </div>
        <div class="health-metrics">
          <div class="health-metric"><strong>${report.referenceCount}</strong><span>正文引用</span></div>
          <div class="health-metric"><strong>${report.targetCount}</strong><span>可引用对象</span></div>
          <div class="health-metric"><strong>${report.issues.length}</strong><span>待处理问题</span></div>
        </div>
      </div>

      <div class="panel-card">
        <div class="panel-card-head">
          <div class="panel-card-title">${getIcon("shield", 12)} 发布门槛</div>
          <button class="icon-btn" data-action="recheck" title="重新检查" aria-label="重新检查">${getIcon("refresh", 13)}</button>
        </div>
        <div class="panel-card-body">
          <div class="issue-summary ${report.issues.length ? "" : "ok"}">
            <div class="issue-summary-main">
              <span class="issue-summary-icon">${getIcon(report.issues.length ? "alert" : "checkCircle", 14)}</span>
              <div>
                <strong>${report.issues.length ? `发布被 ${report.issues.length} 项问题阻止` : "发布前检查已通过"}</strong>
                <span>${report.issues.length ? "点击“发布校验”查看源位置" : "可进入发布确认流程"}</span>
              </div>
            </div>
          </div>
          <div class="gate-list">
            <div class="gate-row ${missing.length ? "fail" : ""}">
              <span class="gate-icon">${getIcon(missing.length ? "close" : "check", 9)}</span>
              引用目标完整
              <span class="gate-value">${missing.length ? `${missing.length} 项缺失` : "通过"}</span>
            </div>
            <div class="gate-row ${cycles.length ? "fail" : ""}">
              <span class="gate-icon">${getIcon(cycles.length ? "close" : "check", 9)}</span>
              无循环引用
              <span class="gate-value">${cycles.length ? `${cycles.length} 个环` : "通过"}</span>
            </div>
            <div class="gate-row ${stale.length ? "fail" : ""}">
              <span class="gate-icon">${getIcon(stale.length ? "close" : "check", 9)}</span>
              文本与锚点同步
              <span class="gate-value">${stale.length ? `${stale.length} 项待同步` : "通过"}</span>
            </div>
          </div>
        </div>
      </div>

      <div class="panel-card">
        <div class="panel-card-head">
          <div class="panel-card-title">${getIcon("layers", 12)} 对象统计 <span class="count">${report.targetCount}</span></div>
          <span class="panel-card-title">${syncedPercent}% 同步</span>
        </div>
        <div class="panel-card-body">
          <div class="kind-stats">
            ${targetKinds
              .map(
                (item) => `
                  <div class="kind-stat">
                    <span class="kind-stat-icon ${item.kind}">${getIcon(item.kind, 13)}</span>
                    <div><strong>${item.count}</strong><span>${KIND_META[item.kind].name} · ${item.refs} 引用</span></div>
                  </div>`,
              )
              .join("")}
          </div>
        </div>
      </div>

      <div class="panel-card">
        <div class="panel-card-head">
          <div class="panel-card-title">${getIcon("alert", 12)} 风险日志 <span class="count">${report.issues.length}</span></div>
          <span class="panel-card-title">实时</span>
        </div>
        <div class="panel-card-body">
          ${
            issuePreview.length
              ? `<div class="issue-list">${issuePreview.map(issueCard).join("")}</div>`
              : `<div class="empty-state"><div class="empty-icon">${getIcon("check", 18)}</div>所有引用目标均有效，链接文本与内部锚点完全同步。</div>`
          }
        </div>
      </div>`;

    const index = `
      <div class="panel-card" style="margin-top:0">
        <div class="panel-card-head">
          <div class="panel-card-title">${getIcon("target", 12)} 对象索引 <span class="count">${report.targetCount}</span></div>
          <span class="panel-card-title"># 内部 ID</span>
        </div>
        <div class="panel-card-body" style="padding-top:2px">
          <div class="index-list">
            ${[...numbered.values()]
              .map((target) => {
                const refs = counts.get(target.id) ?? 0;
                return `
                  <div class="index-row" data-goto-target="${target.id}" role="button" tabindex="0">
                    <span class="index-kind kind-stat-icon ${target.kind}">${getIcon(target.kind, 12)}</span>
                    <div class="index-main">
                      <div class="index-title">${target.kind === "section" ? `${target.number}. ` : ""}${escapeHtml(target.title)}</div>
                      <div class="index-anchor">#${target.anchor} · ${KIND_META[target.kind].name}</div>
                    </div>
                    <span class="index-refs ${refs ? "has-refs" : ""}">${getIcon("link", 9)} ${refs}</span>
                    ${
                      target.kind !== "section"
                        ? `<button class="icon-btn danger" data-delete-secondary="${target.id}" title="删除对象" aria-label="删除对象">${getIcon("trash", 11)}</button>`
                        : ""
                    }
                  </div>`;
              })
              .join("")}
          </div>
        </div>
      </div>
      <div class="panel-card">
        <div class="panel-card-head">
          <div class="panel-card-title">${getIcon("info", 12)} 编号规则</div>
        </div>
        <div class="panel-card-body">
          <div class="graph-note">章节、表格、图与脚注分别连续编号。内部锚点由类型和新编号实时派生，应用重编号时正文链接的显示文本与 href 同步更新。</div>
          <div class="legend-row">
            <span class="legend-item"><i class="legend-dot" style="background:#3268e8"></i>#sec-n</span>
            <span class="legend-item"><i class="legend-dot" style="background:#7462d5"></i>#tbl-n</span>
            <span class="legend-item"><i class="legend-dot" style="background:#138a65"></i>#fig-n</span>
            <span class="legend-item"><i class="legend-dot" style="background:#c57a17"></i>#fn-n</span>
          </div>
        </div>
      </div>`;

    const issues = `
      <div class="panel-card" style="margin-top:0">
        <div class="panel-card-head">
          <div class="panel-card-title">${getIcon("alert", 12)} 全部问题 <span class="count">${report.issues.length}</span></div>
          <button class="btn ghost small" data-action="recheck">${getIcon("refresh", 11)} 重查</button>
        </div>
        <div class="panel-card-body">
          ${
            report.issues.length
              ? `<div class="issue-list">${report.issues.map(fullIssueCard).join("")}</div>`
              : `<div class="empty-state"><div class="empty-icon">${getIcon("check", 18)}</div>未发现循环引用、失效目标或未同步链接。文档满足发布条件。</div>`
          }
        </div>
      </div>
      <div class="panel-card">
        <div class="panel-card-head"><div class="panel-card-title">${getIcon("info", 12)} 校验说明</div></div>
        <div class="panel-card-body">
          <div class="graph-note">循环引用基于章节引用边检测；删除章节、表格、图或脚注后，原引用会保留并标记为失效，以便定位和修复。存在任一阻断项时，发布按钮将保持禁用。</div>
        </div>
      </div>`;

    this.innerHTML = `
      <div class="inspector-head">
        <div class="inspector-title">${getIcon("shield", 14)} 引用检查</div>
        <button class="icon-btn" data-action="recheck" title="重新校验" aria-label="重新校验">${getIcon("refresh", 14)}</button>
      </div>
      <div class="inspector-tabs" role="tablist" aria-label="引用检查视图">
        <button class="inspector-tab ${state.inspectorTab === "health" ? "active" : ""}" data-action="tab" data-tab="health" role="tab" aria-selected="${state.inspectorTab === "health"}">健康概览</button>
        <button class="inspector-tab ${state.inspectorTab === "index" ? "active" : ""}" data-action="tab" data-tab="index" role="tab" aria-selected="${state.inspectorTab === "index"}">对象索引</button>
        <button class="inspector-tab ${state.inspectorTab === "issues" ? "active" : ""}" data-action="tab" data-tab="issues" role="tab" aria-selected="${state.inspectorTab === "issues"}">风险日志 ${report.issues.length ? `<span class="tab-count">${report.issues.length}</span>` : ""}</button>
      </div>
      <div class="inspector-scroll">
        ${state.inspectorTab === "health" ? health : state.inspectorTab === "index" ? index : issues}
      </div>
      <div class="footer-publish">
        <button class="btn primary" data-action="publish" ${state.doc.status === "published" ? "disabled" : ""}>${getIcon("send", 13)} ${state.doc.status === "published" ? "文档已发布" : "发布校验"}</button>
        <div class="footer-hint">${report.issues.length ? "存在阻止发布的问题，点击查看源位置" : "所有引用均已通过完整性校验"}</div>
      </div>`;
  }
}

customElements.define("reference-inspector", ReferenceInspector);
