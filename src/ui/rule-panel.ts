import type { RuleConfig, RuleMode } from "../types.js";
import { BaseComponent } from "./base.js";

const MODE_FIELDS: { key: keyof Omit<RuleConfig, "id" | "name" | "updatedAt">; label: string }[] = [
  { key: "ancestry", label: "祖先链规则" },
  { key: "missingDependency", label: "缺失依赖" },
  { key: "duplicateContent", label: "重复内容" },
  { key: "danglingReference", label: "悬空引用" },
];

const MODES: RuleMode[] = ["error", "warning", "off"];
const MODE_LABEL: Record<RuleMode, string> = {
  error: "错误（阻断发布）",
  warning: "警告",
  off: "关闭",
};

/** 规则配置库：每条规则的四类检查可分别设为错误 / 警告 / 关闭。 */
export class RulePanel extends BaseComponent {
  protected render(): void {
    const style = this.styleElement;
    this.shadowRoot!.replaceChildren(style);
    const { ruleConfigs } = this.store.db;

    const header = this.el(
      "div",
      { class: "row" },
      this.el("h2", {}, "规则配置"),
      this.el("span", { class: "spacer" }),
      this.#button("＋ 新建规则", "primary", () => this.#openEditor()),
    );
    this.shadowRoot!.append(header);

    if (ruleConfigs.length === 0) {
      this.shadowRoot!.append(this.el("p", { class: "muted" }, "暂无规则配置。"));
      return;
    }

    for (const rule of ruleConfigs) {
      const panel = this.el("section", { class: "panel" });
      const titleRow = this.el(
        "div",
        { class: "row" },
        this.el("strong", {}, rule.name),
        this.el("span", { class: "spacer" }),
        this.#button("编辑", "", () => this.#openEditor(rule.id)),
        this.#button("删除", "danger", () => {
          if (window.confirm(`确认删除规则「${rule.name}」？`)) {
            this.store.deleteRuleConfig(rule.id);
          }
        }),
      );
      panel.append(titleRow);
      const table = this.el("table");
      const tbody = this.el("tbody");
      for (const field of MODE_FIELDS) {
        const mode = rule[field.key];
        const badgeClass =
          mode === "error" ? "invalid" : mode === "warning" ? "warning" : "draft";
        tbody.append(
          this.el(
            "tr",
            {},
            this.el("td", {}, field.label),
            this.el(
              "td",
              {},
              this.el("span", { class: `badge ${badgeClass}` }, MODE_LABEL[mode]),
            ),
          ),
        );
      }
      table.append(tbody);
      panel.append(table);
      this.shadowRoot!.append(panel);
    }
  }

  #openEditor(ruleId?: string): void {
    const existing = ruleId
      ? this.store.db.ruleConfigs.find((item) => item.id === ruleId)
      : undefined;
    const dialog = this.el("dialog") as HTMLDialogElement;
    const form = this.el("form", { class: "grid" });
    const idInput = this.el("input", {
      value: existing?.id ?? `rule-${Date.now()}`,
    }) as HTMLInputElement;
    const nameInput = this.el("input", {
      value: existing?.name ?? "",
      placeholder: "规则名称",
    }) as HTMLInputElement;
    form.append(
      this.el("label", {}, "规则 ID", idInput),
      this.el("label", {}, "名称", nameInput),
    );
    const selects = new Map<string, HTMLSelectElement>();
    for (const field of MODE_FIELDS) {
      const select = this.el("select") as HTMLSelectElement;
      for (const mode of MODES) {
        const option = this.el("option", { value: mode }, MODE_LABEL[mode]);
        if ((existing?.[field.key] ?? "warning") === mode) {
          option.setAttribute("selected", "");
        }
        select.append(option);
      }
      selects.set(field.key, select);
      form.append(this.el("label", {}, field.label, select));
    }
    const actions = this.el(
      "div",
      { class: "row" },
      this.el("span", { class: "spacer" }),
      this.#button("取消", "", () => dialog.close()),
      this.#button("保存", "primary", () => {
        const rule: RuleConfig = {
          id: idInput.value.trim(),
          name: nameInput.value.trim() || "未命名规则",
          ancestry: selects.get("ancestry")!.value as RuleMode,
          missingDependency: selects.get("missingDependency")!
            .value as RuleMode,
          duplicateContent: selects.get("duplicateContent")!
            .value as RuleMode,
          danglingReference: selects.get("danglingReference")!
            .value as RuleMode,
          updatedAt: new Date().toISOString(),
        };
        this.store.upsertRuleConfig(rule);
        dialog.close();
      }),
    );
    form.append(actions);
    dialog.append(
      this.el("h2", {}, existing ? "编辑规则" : "新建规则"),
      form,
    );
    dialog.addEventListener("close", () => dialog.remove());
    this.shadowRoot!.append(dialog);
    dialog.showModal();
  }

  #button(
    text: string,
    className: string,
    onClick: () => void,
  ): HTMLButtonElement {
    const button = this.el("button", { type: "button" }, text);
    if (className) {
      button.className = className;
    }
    button.addEventListener("click", onClick);
    return button;
  }
}

customElements.define("rule-panel", RulePanel);
