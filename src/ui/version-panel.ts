import { BaseComponent } from "./base.js";
import "./version-editor.js";

/** 文档版本库：展示祖先链、依赖与引用计数，并提供删除入口。 */
export class VersionPanel extends BaseComponent {
  protected render(): void {
    const style = this.styleElement;
    this.shadowRoot!.replaceChildren(style);
    const { versions, releaseSets, attachments } = this.store.db;

    const header = this.el(
      "div",
      { class: "row" },
      this.el("h2", {}, "文档版本库"),
      this.el("span", { class: "spacer" }),
      this.#button("＋ 新建版本", "primary", () => this.#openEditor()),
    );
    this.shadowRoot!.append(header);

    if (versions.length === 0) {
      this.shadowRoot!.append(
        this.el("p", { class: "muted" }, "版本库为空。"),
      );
      return;
    }

    const table = this.el("table");
    table.append(
      this.el(
        "thead",
        {},
        this.el(
          "tr",
          {},
          this.el("th", {}, "版本"),
          this.el("th", {}, "父版本 / 祖先链"),
          this.el("th", {}, "内容指纹"),
          this.el("th", {}, "依赖"),
          this.el("th", {}, "捆绑附件"),
          this.el("th", {}, "被集合引用"),
          this.el("th", {}, "操作"),
        ),
      ),
    );
    const tbody = this.el("tbody");
    for (const version of versions) {
      const parent = versions.find((item) => item.id === version.parentId);
      const referencedBy = releaseSets.filter((set) =>
        set.versionRefs.some((ref) => ref.versionId === version.id),
      );
      const depText = version.dependencies
        .map((dep) => `${dep.requiredDocId}≥${dep.minVersionId}`)
        .join("；") || "—";
      const attachmentText =
        version.attachmentIds
          .map((id) => attachments.find((item) => item.id === id)?.name ?? id)
          .join("、") || "—";
      const tr = this.el("tr");
      tr.append(
        this.el(
          "td",
          {},
          this.el("strong", {}, version.label),
          this.el("div", { class: "muted mono" }, `${version.id} · ${version.docId}`),
        ),
        this.el(
          "td",
          { class: "mono" },
          parent ? `${parent.label}（${parent.id}）` : "根版本",
        ),
        this.el("td", { class: "mono" }, version.contentHash),
        this.el("td", {}, depText),
        this.el("td", {}, attachmentText),
        this.el(
          "td",
          {},
          referencedBy.length
            ? referencedBy
                .map((set) =>
                  this.el("span", { class: "badge draft" }, set.name),
                )
                .reduce((acc, node) => {
                  acc.append(node);
                  return acc;
                }, this.el("span", { class: "row" }))
            : this.el("span", { class: "muted" }, "无"),
        ),
      );
      const actionCell = this.el("td");
      actionCell.append(
        this.#button("编辑", "", () => this.#openEditor(version.id)),
        this.#button("删除", "danger", () => {
          const warning = referencedBy.length
            ? `\n\n警告：${referencedBy.length} 个发布集合仍引用该版本，删除后它们将立即失效，必须重新选择替代版本。`
            : "";
          if (
            window.confirm(`确认删除版本「${version.label}」？${warning}`)
          ) {
            this.store.deleteVersion(version.id);
          }
        }),
      );
      tr.append(actionCell);
      tbody.append(tr);
    }
    table.append(tbody);
    this.shadowRoot!.append(table);
  }

  #openEditor(versionId?: string): void {
    const editor = document.createElement("version-editor") as HTMLElement & {
      versionId: string | null;
    };
    editor.versionId = versionId ?? null;
    document.body.append(editor);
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

customElements.define("version-panel", VersionPanel);
