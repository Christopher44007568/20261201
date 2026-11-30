import { KIND_META, numberTargets } from "../engine";
import { emit, escapeHtml } from "../dom";
import { icon } from "../icons";
import type { StudioState } from "../store";
import type { TargetKind } from "../types";

const order: TargetKind[] = ["section", "table", "figure", "footnote"];

export class ReferencePicker extends HTMLElement {
  connectedCallback(): void {
    this.addEventListener("click", (event) => {
      const target = event.target as HTMLElement;
      if (
        target.classList.contains("modal-backdrop") ||
        target.closest("[data-close-picker]")
      ) {
        emit(this, "close-picker");
        return;
      }
      const option = target.closest<HTMLElement>("[data-pick-target]");
      if (option?.dataset.pickTarget) {
        emit(this, "choose-picker-target", {
          targetId: option.dataset.pickTarget,
        });
        return;
      }
      if (target.closest("[data-confirm-picker]")) {
        emit(this, "confirm-picker");
      }
    });
  }

  update(state: StudioState): void {
    const picker = state.picker;
    if (!picker) {
      this.innerHTML = "";
      return;
    }
    const numbered = numberTargets(state.doc);
    const source = state.doc.sections.find(
      (section) => section.id === picker.sourceSectionId,
    );
    const sourceTarget = numbered.get(picker.sourceSectionId);
    const current = picker.targetId
      ? numbered.get(picker.targetId)
      : undefined;

    this.innerHTML = `
      <div class="modal-backdrop" role="presentation">
        <section class="dialog narrow" role="dialog" aria-modal="true" aria-labelledby="picker-title">
          <header class="dialog-header">
            <div class="dialog-icon">${icon("link", 18)}</div>
            <div class="dialog-heading">
              <h2 id="picker-title">插入交叉引用</h2>
              <p>源位置：第 ${sourceTarget?.number ?? "-"} 章 ${escapeHtml(source?.title ?? "")} · 引用将追加到本章末尾。</p>
            </div>
            <button class="icon-btn" data-close-picker aria-label="关闭">${icon("close", 16)}</button>
          </header>
          <div class="dialog-body">
            <div class="picker-groups">
              ${order
                .map((kind) => {
                  const targets = [...numbered.values()].filter(
                    (target) => target.kind === kind,
                  );
                  if (!targets.length) return "";
                  return `
                    <section>
                      <div class="picker-group-title">${icon(kind, 12)} ${KIND_META[kind].name}<span class="panel-card-title count">${targets.length}</span></div>
                      <div class="picker-grid">
                        ${targets
                          .map(
                            (target) => `
                              <button
                                class="picker-option ${target.id === picker.targetId ? "selected" : ""}"
                                data-pick-target="${target.id}"
                                type="button"
                              >
                                <span class="kind-stat-icon ${target.kind}">${icon(target.kind, 12)}</span>
                                <span class="picker-option-main">
                                  <strong>${target.kind === "section" ? `${target.number}. ` : ""}${escapeHtml(target.title)}</strong>
                                  <span>${escapeHtml(target.label)} · #${target.anchor}</span>
                                </span>
                                ${target.id === picker.targetId ? `<span class="pick-check">${icon("check", 11)}</span>` : ""}
                              </button>`,
                          )
                          .join("")}
                      </div>
                    </section>`;
                })
                .join("")}
            </div>
            ${
              current?.kind === "section" &&
              current.id === picker.sourceSectionId
                ? `<div class="notice" style="margin-top:12px">${icon("alert", 13)} 当前选择了源章节自身，将产生自引用环。系统允许插入，但发布校验会阻止发布并列出源位置。</div>`
                : ""
            }
          </div>
          <footer class="dialog-footer">
            <span class="footer-hint" style="margin:0">${current ? `已选择：${escapeHtml(current.title)} · #${current.anchor}` : "请选择一个引用目标"}</span>
            <span class="dialog-footer-spacer"></span>
            <button class="btn" data-close-picker>取消</button>
            <button class="btn primary" data-confirm-picker ${current ? "" : "disabled"}>${icon("plus", 12)} 插入引用</button>
          </footer>
        </section>
      </div>`;
  }
}

customElements.define("reference-picker", ReferencePicker);
