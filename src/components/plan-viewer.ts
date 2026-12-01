import type { OpKind, PlanOp } from "../types.js";

const KIND_LABELS: Record<OpKind, string> = {
  rename: "字段重命名/废弃",
  "unit-convert": "单位迁移",
  "remove-deprecated": "移除废弃字段",
  "default-change": "默认值变化",
  move: "结构迁移",
};

const KIND_ORDER: OpKind[] = ["rename", "unit-convert", "move", "default-change", "remove-deprecated"];

function formatValue(value: unknown): string {
  if (value === undefined) return "（移除）";
  return JSON.stringify(value);
}

export class PlanViewer extends HTMLElement {
  private ops: PlanOp[] = [];

  set plan(ops: PlanOp[]) {
    this.ops = ops;
    this.render();
  }

  get plan(): PlanOp[] {
    return this.ops;
  }

  private render(): void {
    if (this.ops.length === 0) {
      this.innerHTML = `<p class="empty">暂无变更计划。请先在左侧加载旧版配置并点击「生成变更计划」。</p>`;
      return;
    }
    const groups = KIND_ORDER.map((kind) => ({
      kind,
      items: this.ops.filter((op) => op.kind === kind),
    })).filter((group) => group.items.length > 0);

    this.innerHTML = `
      <h3>变更计划（${this.ops.length} 项操作，可逐项勾选）</h3>
      ${groups
        .map(
          (group) => `
        <section class="op-group op-kind-${group.kind}">
          <h4>${KIND_LABELS[group.kind]}（${group.items.length}）</h4>
          ${group.items
            .map(
              (op) => `
            <label class="op-item">
              <input type="checkbox" data-op-id="${op.id}" ${op.enabled ? "checked" : ""} />
              <span class="op-body">
                <span class="op-desc">${op.description}</span>
                <span class="op-path">${op.path}</span>
                <span class="op-values">
                  <code class="before">${formatValue(op.before)}</code>
                  <span class="arrow">→</span>
                  <code class="after">${formatValue(op.after)}</code>
                </span>
              </span>
            </label>`,
            )
            .join("")}
        </section>`,
        )
        .join("")}
    `;
    this.querySelectorAll<HTMLInputElement>("input[data-op-id]").forEach((checkbox) => {
      checkbox.addEventListener("change", () => {
        const op = this.ops.find((candidate) => candidate.id === checkbox.dataset.opId);
        if (op) {
          op.enabled = checkbox.checked;
          this.dispatchEvent(new CustomEvent("plan-change", { detail: this.ops, bubbles: true }));
        }
      });
    });
  }
}

customElements.define("plan-viewer", PlanViewer);
