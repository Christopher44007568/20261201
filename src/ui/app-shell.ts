import { BaseComponent } from "./base.js";
import "./release-panel.js";
import "./version-panel.js";
import "./attachment-panel.js";
import "./rule-panel.js";

type TabId = "releases" | "versions" | "attachments" | "rules";

const TABS: { id: TabId; label: string; tag: string }[] = [
  { id: "releases", label: "发布集合", tag: "release-panel" },
  { id: "versions", label: "文档版本库", tag: "version-panel" },
  { id: "attachments", label: "附件库", tag: "attachment-panel" },
  { id: "rules", label: "规则配置", tag: "rule-panel" },
];

/** 应用外壳：顶部工具栏 + 标签页导航，全部数据交互在本地完成。 */
export class AppShell extends BaseComponent {
  #active: TabId = "releases";

  protected render(): void {
    const style = this.styleElement;
    this.shadowRoot!.replaceChildren(style);

    const header = this.el("header", { class: "panel" });
    const titleRow = this.el(
      "div",
      { class: "row" },
      this.el("h1", { style: "font-size:20px;margin:0" }, "档案版本发布清单器"),
      this.el(
        "span",
        { class: "muted" },
        "纯本地数据 · 无后端 / 无云服务 / 无账号",
      ),
      this.el("span", { class: "spacer" }),
      this.#button("导出 JSON", "", () => this.#export()),
      this.#button("导入 JSON", "", () => this.#import()),
      this.#button("恢复示例数据", "danger", () => {
        if (window.confirm("将清空当前数据并恢复内置示例，确认继续？")) {
          this.store.resetToSeed();
        }
      }),
      this.#button("清空全部", "danger", () => {
        if (window.confirm("确认清空全部本地数据？此操作不可撤销。")) {
          this.store.clearAll();
        }
      }),
    );
    header.append(titleRow);

    const nav = this.el("nav", {
      class: "row",
      style: "margin-top:12px",
    });
    for (const tab of TABS) {
      const button = this.#button(tab.label, tab.id === this.#active ? "primary" : "", () => {
        this.#active = tab.id;
        this.render();
      });
      nav.append(button);
    }
    header.append(nav);
    this.shadowRoot!.append(header);

    const activeTab = TABS.find((tab) => tab.id === this.#active)!;
    const content = document.createElement(activeTab.tag);
    const wrapper = this.el(
      "main",
      { style: "margin-top:14px;display:grid;gap:14px" },
      content,
    );
    this.shadowRoot!.append(wrapper);
  }

  #export(): void {
    const blob = new Blob([this.store.exportJson()], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `archive-release-${Date.now()}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  #import(): void {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "application/json";
    input.addEventListener("change", () => {
      const file = input.files?.[0];
      if (!file) {
        return;
      }
      const reader = new FileReader();
      reader.addEventListener("load", () => {
        try {
          this.store.importJson(String(reader.result));
          window.alert("导入成功。");
        } catch (error) {
          window.alert(`导入失败：${(error as Error).message}`);
        }
      });
      reader.readAsText(file);
    });
    input.click();
  }

  #button(
    text: string,
    className: string,
    onClick: () => void,
  ): HTMLButtonElement {
    const button = this.el("button", {}, text);
    if (className) {
      button.className = className;
    }
    button.addEventListener("click", onClick);
    return button;
  }
}

customElements.define("app-shell", AppShell);
