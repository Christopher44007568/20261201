import type { DocVersion, VersionDependency } from "../types.js";
import { BaseComponent } from "./base.js";

/** 新建 / 编辑文档版本；父版本选择决定祖先链。 */
export class VersionEditor extends BaseComponent {
  versionId: string | null = null;
  private dialog: HTMLDialogElement | null = null;

  override connectedCallback(): void {
    super.connectedCallback();
    this.#open();
  }

  protected render(): void {
    // 打开时构建一次。
  }

  #open(): void {
    const db = this.store.db;
    const existing = this.versionId
      ? db.versions.find((item) => item.id === this.versionId)
      : undefined;
    const dialog = this.el("dialog") as HTMLDialogElement;
    this.dialog = dialog;
    const form = this.el("form", { class: "grid grid-2" });

    const idInput = this.el("input", {
      value: existing?.id ?? `v-${Date.now()}`,
    }) as HTMLInputElement;
    const docInput = this.el("input", {
      value: existing?.docId ?? "DOC-NEW",
    }) as HTMLInputElement;
    const labelInput = this.el("input", {
      value: existing?.label ?? "",
      placeholder: "例如：政策文件 v4",
    }) as HTMLInputElement;
    const hashInput = this.el("input", {
      value: existing?.contentHash ?? `hash-${Date.now()}`,
    }) as HTMLInputElement;

    const parentSelect = this.el("select") as HTMLSelectElement;
    parentSelect.append(this.el("option", { value: "" }, "（根版本，无父版本）"));
    for (const version of db.versions) {
      if (version.id === existing?.id) {
        continue;
      }
      const option = this.el(
        "option",
        { value: version.id },
        `${version.label}（${version.docId}）`,
      );
      if (existing?.parentId === version.id) {
        option.setAttribute("selected", "");
      }
      parentSelect.append(option);
    }

    const noteInput = this.el("textarea", {}, existing?.note ?? "");
    form.append(
      this.el("label", {}, "版本 ID（唯一）", idInput),
      this.el("label", {}, "文档 ID（同文档多版本共享）", docInput),
      this.el("label", {}, "版本名称", labelInput),
      this.el("label", {}, "内容指纹", hashInput),
      this.el("label", {}, "父版本", parentSelect),
      this.el("label", {}, "备注", noteInput),
    );

    form.append(this.el("h3", {}, "捆绑附件 ID（逗号分隔）"));
    const attachmentInput = this.el(
      "input",
      { value: existing?.attachmentIds.join(", ") ?? "" },
    );
    form.append(attachmentInput);

    form.append(this.el("h3", {}, "依赖（每行：被依赖文档ID:最低版本ID）"));
    const depText = (existing?.dependencies ?? [])
      .map((dep) => `${dep.requiredDocId}:${dep.minVersionId}`)
      .join("\n");
    const dependencyInput = this.el("textarea", {}, depText);
    form.append(dependencyInput);

    const actions = this.el(
      "div",
      { class: "row" },
      this.el("span", { class: "spacer" }),
      this.#button("取消", "", () => dialog.close()),
      this.#button("保存", "primary", () => {
        this.#save(idInput.value, docInput.value, labelInput.value, hashInput.value, parentSelect.value, noteInput.value, attachmentInput.value, dependencyInput.value, existing ?? null);
      }),
    );
    form.append(actions);
    dialog.append(
      this.el("h2", {}, existing ? "编辑版本" : "新建版本"),
      form,
    );
    dialog.addEventListener("close", () => this.remove());
    this.shadowRoot!.append(dialog);
    dialog.showModal();
  }

  #save(
    id: string,
    docId: string,
    label: string,
    contentHash: string,
    parentId: string,
    note: string,
    attachmentText: string,
    dependencyText: string,
    existing: DocVersion | null,
  ): void {
    if (!id.trim() || !docId.trim() || !label.trim()) {
      window.alert("版本 ID、文档 ID 与名称为必填项。");
      return;
    }
    const attachmentIds = attachmentText
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
    const dependencies: VersionDependency[] = dependencyText
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [requiredDocId, minVersionId] = line.split(":");
        return {
          requiredDocId: requiredDocId.trim(),
          minVersionId: minVersionId.trim(),
        };
      });
    const version: DocVersion = {
      id: id.trim(),
      docId: docId.trim(),
      label: label.trim(),
      parentId: parentId || null,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
      contentHash: contentHash.trim(),
      attachmentIds,
      dependencies,
      note,
    };
    this.store.upsertVersion(version);
    this.dialog?.close();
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

customElements.define("version-editor", VersionEditor);
