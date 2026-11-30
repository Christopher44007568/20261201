import { locationText } from "../engine";
import { emit, escapeHtml } from "../dom";
import { icon as getIcon } from "../icons";
import type { StudioState } from "../store";

export class RenumberDialog extends HTMLElement {
  connectedCallback(): void {
    this.addEventListener("click", (event) => {
      const target = event.target as HTMLElement;
      if (
        target.classList.contains("modal-backdrop") ||
        target.closest("[data-cancel-preview]")
      ) {
        emit(this, "cancel-preview");
        return;
      }
      if (target.closest("[data-apply-preview]")) {
        emit(this, "apply-preview");
      }
    });

    this.addEventListener("change", (event) => {
      const input = event.target as HTMLInputElement;
      if (input.matches("[data-ref-toggle]")) {
        emit(this, "toggle-preview-ref", {
          refId: input.dataset.refToggle,
          selected: input.checked,
        });
      } else if (input.matches("[data-select-all]")) {
        emit(this, "toggle-all-preview-refs", { selected: input.checked });
      }
    });
  }

  update(state: StudioState): void {
    const preview = state.preview;
    if (!preview) {
      this.innerHTML = "";
      return;
    }
    const selected = preview.referenceChanges.filter(
      (change) => change.selected,
    ).length;
    const allSelected =
      preview.referenceChanges.length === 0 ||
      selected === preview.referenceChanges.length;
    const hasChanges =
      preview.changes.length > 0 || preview.referenceChanges.length > 0;
    const targetChanges = preview.changes;

    this.innerHTML = `
      <div class="modal-backdrop" role="presentation">
        <section class="dialog" role="dialog" aria-modal="true" aria-labelledby="renumber-title">
          <header class="dialog-header">
            <div class="dialog-icon">${getIcon("refresh", 18)}</div>
            <div class="dialog-heading">
              <h2 id="renumber-title">重编号影响预览</h2>
              <p>章节顺序已进入待应用状态。确认以下编号与正文链接变更后，再同步到文档。</p>
            </div>
            <button class="icon-btn" data-cancel-preview aria-label="关闭">${getIcon("close", 16)}</button>
          </header>
          <div class="dialog-body">
            <div class="dialog-summary">
              <div class="summary-tile"><strong>${targetChanges.length}</strong><span>对象编号 / 内部 ID 变更</span></div>
              <div class="summary-tile"><strong>${preview.referenceChanges.length}</strong><span>正文引用需要更新</span></div>
              <div class="summary-tile"><strong>${selected}</strong><span>已选择同步的引用</span></div>
            </div>

            ${
              !hasChanges
                ? `<div class="publish-hero success" style="margin-top:4px">
                    <div class="publish-icon">${getIcon("check", 22)}</div>
                    <h3>编号状态一致</h3>
                    <p>当前章节顺序、对象编号、引用文本与内部 ID 已经同步，没有需要应用的变更。</p>
                  </div>`
                : `
                  <section class="preview-section">
                    <div class="preview-heading">
                      <h3>${getIcon("target", 12)} 编号与内部 ID 变更</h3>
                      <span class="hint">目标对象将自动同步，无需逐项选择</span>
                    </div>
                    ${
                      targetChanges.length
                        ? `<div class="change-table">
                            <div class="change-row head">
                              <span></span><span>引用对象</span><span>显示编号</span><span>内部 ID</span>
                            </div>
                            ${targetChanges
                              .map(
                                (change) => `
                                  <div class="change-row">
                                    <span class="change-kind ${change.kind}">${getIcon(change.kind, 12)}</span>
                                    <span class="change-name">${escapeHtml(change.title)}</span>
                                    <span class="number-shift"><span class="old-value">${escapeHtml(change.oldLabel)}</span> ${getIcon("arrowRight", 10)} <b>${escapeHtml(change.newLabel)}</b></span>
                                    <span class="anchor-shift">${escapeHtml(change.oldAnchor)} <b>→ ${escapeHtml(change.newAnchor)}</b></span>
                                  </div>`,
                              )
                              .join("")}
                          </div>`
                        : `<div class="notice">${getIcon("info", 13)} 对象编号没有变化，但正文中仍有链接需要同步。</div>`
                    }
                  </section>

                  <section class="preview-section">
                    <div class="preview-heading">
                      <h3>${getIcon("link", 12)} 受影响的正文引用</h3>
                      <label class="select-all">
                        <input type="checkbox" data-select-all ${allSelected ? "checked" : ""} />
                        全选 ${preview.referenceChanges.length} 处
                      </label>
                    </div>
                    ${
                      preview.referenceChanges.length
                        ? `<div class="ref-change-list">
                            ${preview.referenceChanges
                              .map(
                                (change) => `
                                  <label class="ref-change ${change.selected ? "" : "unselected"}">
                                    <input type="checkbox" data-ref-toggle="${change.refId}" ${change.selected ? "checked" : ""} />
                                    <span class="check-control"></span>
                                    <span class="ref-source">
                                      <strong>${escapeHtml(change.location.sectionTitle)}</strong>
                                      <span>${locationText(change.location)}</span>
                                    </span>
                                    <span class="ref-text-shift">
                                      <span class="old-value">${escapeHtml(change.oldDisplay)}</span>
                                      ${getIcon("arrowRight", 10)}
                                      <span class="new-value">${escapeHtml(change.newDisplay)}</span>
                                    </span>
                                    <span class="ref-anchor-shift">${escapeHtml(change.oldAnchor)} → ${escapeHtml(change.newAnchor)}</span>
                                  </label>`,
                              )
                              .join("")}
                          </div>`
                        : `<div class="notice">${getIcon("info", 13)} 所有正文引用的显示文本与锚点均已同步。</div>`
                    }
                    ${
                      selected < preview.referenceChanges.length
                        ? `<div class="notice" style="margin-top:8px">${getIcon("alert", 13)} 未选择的引用会保留旧文本与旧锚点，发布校验将阻止发布，直到重新同步。</div>`
                        : ""
                    }
                  </section>
                `
            }
          </div>
          <footer class="dialog-footer">
            <span class="footer-hint" style="margin:0">${hasChanges ? "应用后可通过左下角撤销恢复" : "编号自动化检查完成"}</span>
            <span class="dialog-footer-spacer"></span>
            <button class="btn" data-cancel-preview>${hasChanges ? "取消" : "关闭"}</button>
            <button class="btn primary" data-apply-preview ${!hasChanges ? "disabled" : ""}>
              ${iconForApply(selected > 0)}
              应用${hasChanges ? ` ${selected} 处引用同步` : ""}
            </button>
          </footer>
        </section>
      </div>`;
  }
}

function iconForApply(active: boolean): string {
  return getIcon(active ? "check" : "checkCircle", 13);
}

customElements.define("renumber-dialog", RenumberDialog);
