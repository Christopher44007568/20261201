import type { ReleaseValidation } from "../types.js";
import { BaseComponent } from "./base.js";

/** 以徽章 + 列表形式展示发布集合的校验问题。 */
export class IssueList extends BaseComponent {
  #validation: ReleaseValidation | null = null;

  set validation(value: ReleaseValidation | null) {
    this.#validation = value;
    if (this.isConnected) {
      this.render();
    }
  }

  protected render(): void {
    const style = this.styleElement;
    this.shadowRoot!.replaceChildren(style);
    if (!this.#validation) {
      return;
    }
    const { issues, errorCount, warningCount, publishable } = this.#validation;
    const summary = this.el(
      "div",
      { class: "row" },
      this.el("span", { class: "badge error" }, `错误 ${errorCount}`),
      this.el(
        "span",
        { class: "badge warning" },
        `警告 ${warningCount}`,
      ),
      publishable
        ? this.el("span", { class: "badge published" }, "可发布")
        : this.el("span", { class: "badge invalid" }, "不可发布"),
    );
    this.shadowRoot!.append(summary);
    if (issues.length === 0) {
      this.shadowRoot!.append(
        this.el("p", { class: "ok-text" }, "未发现问题，集合可以发布。"),
      );
      return;
    }
    const list = this.el("div");
    for (const item of issues) {
      list.append(
        this.el(
          "div",
          { class: "issue" },
          this.el(
            "span",
            { class: `badge ${item.severity}` },
            item.severity === "error" ? "错误" : "警告",
          ),
          this.el("code", {}, item.code),
          this.el("span", {}, item.message),
        ),
      );
    }
    this.shadowRoot!.append(list);
  }
}

customElements.define("issue-list", IssueList);
