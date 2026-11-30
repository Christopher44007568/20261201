import { emit, escapeHtml, formatTime } from "../dom";
import { icon } from "../icons";
import type { StudioState } from "../store";
import type { Issue } from "../types";

function publishIssue(issue: Issue): string {
  return `
    <div class="issue-item ${issue.severity}">
      <span class="issue-item-icon">${icon(issue.code === "reference-cycle" ? "cycle" : "alert", 14)}</span>
      <div class="issue-item-title">${escapeHtml(issue.title)}</div>
      <div class="issue-item-detail">${escapeHtml(issue.detail)}</div>
      <div class="issue-location-list">
        ${issue.sources
          .map(
            (source) => `
              <div class="issue-location">
                ${icon("section", 9)}
                <span>${escapeHtml(source.location.sectionTitle)} · 第 ${source.location.paragraphIndex + 1} 段 · 第 ${source.location.refIndex + 1} 处</span>
                <code>${escapeHtml(source.location.paragraphId)}</code>
                <button class="locate-link" data-goto-section="${source.location.sectionId}" data-goto-ref="${source.refId ?? ""}">定位</button>
              </div>`,
          )
          .join("")}
      </div>
    </div>`;
}

export class PublishDialog extends HTMLElement {
  connectedCallback(): void {
    this.addEventListener("click", (event) => {
      const target = event.target as HTMLElement;
      if (
        target.classList.contains("modal-backdrop") ||
        target.closest("[data-close-publish]")
      ) {
        emit(this, "close-publish");
        return;
      }
      const locate = target.closest<HTMLElement>("[data-goto-section]");
      if (locate) {
        emit(this, "locate", {
          sectionId: locate.dataset.gotoSection,
          refId: locate.dataset.gotoRef || undefined,
        });
        return;
      }
      if (target.closest("[data-confirm-publish]")) {
        emit(this, "confirm-publish");
      }
      if (target.closest("[data-export-after-publish]")) {
        emit(this, "export-document");
      }
    });
  }

  update(state: StudioState): void {
    const publish = state.publish;
    if (!publish) {
      this.innerHTML = "";
      return;
    }
    const { report, phase } = publish;
    const errorCount = report.issues.length;
    const cycleCount = report.issues.filter(
      (issue) => issue.code === "reference-cycle",
    ).length;
    const missingSources = report.issues
      .filter((issue) => issue.code === "missing-target")
      .reduce((sum, issue) => sum + issue.sources.length, 0);
    const staleSources = report.issues
      .filter((issue) => issue.code === "stale-reference")
      .reduce((sum, issue) => sum + issue.sources.length, 0);
    const affectedSources = report.issues.reduce(
      (sum, issue) => sum + issue.sources.length,
      0,
    );

    if (phase === "blocked") {
      this.innerHTML = `
        <div class="modal-backdrop" role="presentation">
          <section class="dialog narrow" role="alertdialog" aria-modal="true" aria-labelledby="publish-title">
            <header class="dialog-header">
              <div class="dialog-icon danger">${icon("shield", 18)}</div>
              <div class="dialog-heading">
                <h2 id="publish-title">发布已阻止</h2>
                <p>校验发现 ${errorCount} 项阻断问题，共涉及 ${affectedSources} 处源位置。请修复后重新校验。</p>
              </div>
              <button class="icon-btn" data-close-publish aria-label="关闭">${icon("close", 16)}</button>
            </header>
            <div class="dialog-body">
              <div class="publish-hero">
                <div class="publish-icon">${icon("alert", 22)}</div>
                <h3>文档未通过交叉引用完整性检查</h3>
                <p>循环引用与指向已删除目标的引用均属于阻断项。以下列出每个受影响的源位置。</p>
              </div>
              <div class="issue-list dialog-issues">
                ${report.issues.map(publishIssue).join("")}
              </div>
            </div>
            <footer class="dialog-footer">
              <span class="footer-hint" style="margin:0">循环 ${cycleCount} · 删除 ${missingSources} · 未同步 ${staleSources}</span>
              <span class="dialog-footer-spacer"></span>
              <button class="btn" data-close-publish>返回修复</button>
              <button class="btn primary" disabled>${icon("lock", 12)} 无法发布</button>
            </footer>
          </section>
        </div>`;
      return;
    }

    if (phase === "published") {
      this.innerHTML = `
        <div class="modal-backdrop" role="presentation">
          <section class="dialog narrow" role="dialog" aria-modal="true" aria-labelledby="published-title">
            <header class="dialog-header">
              <div class="dialog-icon success">${icon("checkCircle", 18)}</div>
              <div class="dialog-heading">
                <h2 id="published-title">文档已发布</h2>
                <p>${escapeHtml(state.doc.title)} · ${escapeHtml(state.doc.version)}</p>
              </div>
              <button class="icon-btn" data-close-publish aria-label="关闭">${icon("close", 16)}</button>
            </header>
            <div class="dialog-body">
              <div class="publish-hero success">
                <div class="publish-icon">${icon("check", 23)}</div>
                <h3>交叉引用检查全部通过</h3>
                <p>链接显示文本、内部锚点与对象编号一致。发布状态仅保存在当前浏览器。</p>
                <div class="publish-manifest">
                  <div class="manifest-row">${icon("checkCircle", 12)} 已校验引用 <strong>${report.referenceCount} 处</strong></div>
                  <div class="manifest-row">${icon("checkCircle", 12)} 内部 ID 同步 <strong>${report.targetCount} 个</strong></div>
                  <div class="manifest-row">${icon("checkCircle", 12)} 循环 / 失效引用 <strong>0 项</strong></div>
                  <div class="manifest-row">${icon("clock", 12)} 发布时间 <strong>${formatTime(report.checkedAt)}</strong></div>
                </div>
              </div>
            </div>
            <footer class="dialog-footer">
              <button class="btn" data-export-after-publish>${icon("download", 12)} 导出快照</button>
              <span class="dialog-footer-spacer"></span>
              <button class="btn primary" data-close-publish>${icon("check", 12)} 完成</button>
            </footer>
          </section>
        </div>`;
      return;
    }

    this.innerHTML = `
      <div class="modal-backdrop" role="presentation">
        <section class="dialog narrow" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
          <header class="dialog-header">
            <div class="dialog-icon success">${icon("shield", 18)}</div>
            <div class="dialog-heading">
              <h2 id="confirm-title">发布前检查通过</h2>
              <p>全部 ${report.referenceCount} 处引用均指向有效目标，文本与内部 ID 已同步。</p>
            </div>
            <button class="icon-btn" data-close-publish aria-label="关闭">${icon("close", 16)}</button>
          </header>
          <div class="dialog-body">
            <div class="publish-hero success">
              <div class="publish-icon">${icon("check", 23)}</div>
              <h3>准备发布 ${escapeHtml(state.doc.code)}</h3>
              <p>确认后将文档标记为已发布。所有数据始终保留在浏览器本地。</p>
              <div class="publish-manifest">
                <div class="manifest-row">${icon("checkCircle", 12)} 引用目标完整性 <strong>${report.targetCount} / ${report.targetCount}</strong></div>
                <div class="manifest-row">${icon("checkCircle", 12)} 链接与 ID 同步 <strong>${report.syncedCount} / ${report.referenceCount}</strong></div>
                <div class="manifest-row">${icon("checkCircle", 12)} 循环引用 <strong>0 项</strong></div>
                <div class="manifest-row">${icon("clock", 12)} 校验时间 <strong>${formatTime(report.checkedAt)}</strong></div>
              </div>
            </div>
          </div>
          <footer class="dialog-footer">
            <span class="footer-hint" style="margin:0">发布状态将写入本地文档</span>
            <span class="dialog-footer-spacer"></span>
            <button class="btn" data-close-publish>返回检查</button>
            <button class="btn primary" data-confirm-publish>${icon("send", 12)} 确认发布</button>
          </footer>
        </section>
      </div>`;
  }
}

customElements.define("publish-dialog", PublishDialog);
