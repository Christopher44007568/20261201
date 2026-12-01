import type { Attachment } from "../types.js";
import { BaseComponent } from "./base.js";

/** 附件库：按内容指纹识别重复，全部为本地模拟元数据。 */
export class AttachmentPanel extends BaseComponent {
  protected render(): void {
    const style = this.styleElement;
    this.shadowRoot!.replaceChildren(style);
    const { attachments, versions, releaseSets } = this.store.db;

    const header = this.el(
      "div",
      { class: "row" },
      this.el("h2", {}, "附件库"),
      this.el("span", { class: "spacer" }),
      this.#button("＋ 新建附件", "primary", () => this.#openEditor()),
    );
    this.shadowRoot!.append(header);

    if (attachments.length === 0) {
      this.shadowRoot!.append(this.el("p", { class: "muted" }, "暂无附件。"));
      return;
    }

    const hashCounts = new Map<string, number>();
    for (const attachment of attachments) {
      hashCounts.set(
        attachment.contentHash,
        (hashCounts.get(attachment.contentHash) ?? 0) + 1,
      );
    }
    const table = this.el("table");
    table.append(
      this.el(
        "thead",
        {},
        this.el(
          "tr",
          {},
          this.el("th", {}, "名称"),
          this.el("th", {}, "类型 / 大小"),
          this.el("th", {}, "内容指纹"),
          this.el("th", {}, "引用"),
          this.el("th", {}, "操作"),
        ),
      ),
    );
    const tbody = this.el("tbody");
    for (const attachment of attachments) {
      const versionRefs = versions.filter((version) =>
        version.attachmentIds.includes(attachment.id),
      );
      const setRefs = releaseSets.filter((set) =>
        set.attachmentIds.includes(attachment.id),
      );
      const duplicate = (hashCounts.get(attachment.contentHash) ?? 0) > 1;
      const tr = this.el("tr");
      tr.append(
        this.el(
          "td",
          {},
          this.el("strong", {}, attachment.name),
          duplicate
            ? this.el(
                "div",
                {},
                this.el("span", { class: "badge warning" }, "指纹重复"),
              )
            : document.createTextNode(""),
        ),
        this.el(
          "td",
          { class: "muted" },
          `${attachment.mime.split("/").pop()} · ${(attachment.sizeBytes / 1024).toFixed(1)} KB`,
        ),
        this.el("td", { class: "mono" }, attachment.contentHash),
        this.el(
          "td",
          { class: "muted" },
          `版本 ${versionRefs.length} · 集合 ${setRefs.length}`,
        ),
      );
      const actionCell = this.el("td");
      actionCell.append(
        this.#button("编辑", "", () => this.#openEditor(attachment.id)),
        this.#button("删除", "danger", () => {
          if (window.confirm(`确认删除附件「${attachment.name}」？`)) {
            this.store.deleteAttachment(attachment.id);
          }
        }),
      );
      tr.append(actionCell);
      tbody.append(tr);
    }
    table.append(tbody);
    this.shadowRoot!.append(table);
  }

  #openEditor(attachmentId?: string): void {
    const existing = attachmentId
      ? this.store.db.attachments.find((item) => item.id === attachmentId)
      : undefined;
    const dialog = this.el("dialog") as HTMLDialogElement;
    const form = this.el("form", { class: "grid grid-2" });
    const idInput = this.el("input", {
      value: existing?.id ?? `att-${Date.now()}`,
    }) as HTMLInputElement;
    const nameInput = this.el("input", {
      value: existing?.name ?? "",
    }) as HTMLInputElement;
    const mimeInput = this.el("input", {
      value: existing?.mime ?? "application/octet-stream",
    }) as HTMLInputElement;
    const sizeInput = this.el("input", {
      type: "number",
      value: String(existing?.sizeBytes ?? 0),
    }) as HTMLInputElement;
    const hashInput = this.el("input", {
      value: existing?.contentHash ?? `hash-att-${Date.now()}`,
    }) as HTMLInputElement;
    form.append(
      this.el("label", {}, "附件 ID", idInput),
      this.el("label", {}, "名称", nameInput),
      this.el("label", {}, "MIME 类型", mimeInput),
      this.el("label", {}, "大小（字节）", sizeInput),
      this.el("label", {}, "内容指纹", hashInput),
    );
    const actions = this.el(
      "div",
      { class: "row" },
      this.el("span", { class: "spacer" }),
      this.#button("取消", "", () => dialog.close()),
      this.#button("保存", "primary", () => {
        const attachment: Attachment = {
          id: idInput.value.trim(),
          name: nameInput.value.trim() || "未命名附件",
          mime: mimeInput.value.trim(),
          sizeBytes: Number(sizeInput.value) || 0,
          contentHash: hashInput.value.trim(),
          createdAt: existing?.createdAt ?? new Date().toISOString(),
        };
        this.store.upsertAttachment(attachment);
        dialog.close();
      }),
    );
    form.append(actions);
    dialog.append(
      this.el("h2", {}, existing ? "编辑附件" : "新建附件"),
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

customElements.define("attachment-panel", AttachmentPanel);
