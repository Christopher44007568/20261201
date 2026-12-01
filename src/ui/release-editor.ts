import type { ReleaseSet } from "../types.js";
import { BaseComponent } from "./base.js";

/** 新建 / 编辑发布集合的模态对话框。 */
export class ReleaseEditor extends BaseComponent {
  setId: string | null = null;
  private dialog: HTMLDialogElement | null = null;

  override connectedCallback(): void {
    super.connectedCallback();
    this.#open();
  }

  protected render(): void {
    // 对话框内容在打开时一次性构建。
  }

  #open(): void {
    const db = this.store.db;
    const existing = this.setId
      ? db.releaseSets.find((item) => item.id === this.setId)
      : undefined;
    const dialog = this.el("dialog") as HTMLDialogElement;
    this.dialog = dialog;
    const form = this.el("form", { class: "grid" });

    const nameInput = this.el("input", {
      value: existing?.name ?? "",
      placeholder: "发布集合名称",
    }) as HTMLInputElement;
    form.append(this.el("label", {}, "名称", nameInput));

    const ruleSelect = this.el("select") as HTMLSelectElement;
    for (const rule of db.ruleConfigs) {
      const option = this.el("option", { value: rule.id }, rule.name);
      if (existing?.ruleConfigId === rule.id) {
        option.setAttribute("selected", "");
      }
      ruleSelect.append(option);
    }
    if (!existing && db.ruleConfigs[0]) {
      ruleSelect.value = db.ruleConfigs[0].id;
    }
    form.append(this.el("label", {}, "规则配置", ruleSelect));

    const selected = new Set(existing?.versionRefs.map((ref) => ref.versionId));
    form.append(this.el("h3", {}, "文档版本（多选）"));
    const versionBox = this.el("div", { class: "grid" });
    for (const version of db.versions) {
      const checkbox = this.el("input", {
        type: "checkbox",
        value: version.id,
        "data-group": "version",
      }) as HTMLInputElement;
      checkbox.checked = selected.has(version.id);
      const label = this.el(
        "label",
        { style: "display:flex;gap:8px;align-items:center;color:var(--ink)" },
        checkbox,
        this.el(
          "span",
          {},
          `${version.label}（${version.docId} · ${version.contentHash}）`,
        ),
      );
      versionBox.append(label);
    }
    form.append(versionBox);

    const selectedAttachments = new Set(existing?.attachmentIds);
    form.append(this.el("h3", {}, "集合附件（多选）"));
    const attachmentBox = this.el("div", { class: "grid" });
    for (const attachment of db.attachments) {
      const checkbox = this.el("input", {
        type: "checkbox",
        value: attachment.id,
        "data-group": "attachment",
      }) as HTMLInputElement;
      checkbox.checked = selectedAttachments.has(attachment.id);
      const label = this.el(
        "label",
        { style: "display:flex;gap:8px;align-items:center;color:var(--ink)" },
        checkbox,
        this.el(
          "span",
          {},
          `${attachment.name}（${attachment.contentHash}）`,
        ),
      );
      attachmentBox.append(label);
    }
    form.append(attachmentBox);

    const actions = this.el(
      "div",
      { class: "row" },
      this.el("span", { class: "spacer" }),
      this.#button("取消", "", () => dialog.close()),
      this.#button("保存", "primary", () => {
        this.#save(form, existing ?? null);
      }),
    );
    form.append(actions);
    dialog.append(
      this.el("h2", {}, existing ? "编辑发布集合" : "新建发布集合"),
      form,
    );
    dialog.addEventListener("close", () => this.remove());
    this.shadowRoot!.append(dialog);
    dialog.showModal();
  }

  #save(form: HTMLFormElement, existing: ReleaseSet | null): void {
    const name = (form.querySelector("input") as HTMLInputElement).value.trim();
    if (!name) {
      window.alert("请填写发布集合名称。");
      return;
    }
    const ruleId = (form.querySelectorAll("select")[0] as HTMLSelectElement)
      .value;
    const versionIds = [
      ...form.querySelectorAll<HTMLInputElement>(
        'input[type="checkbox"][data-group="version"]',
      ),
    ]
      .filter((input) => input.checked)
      .map((input) => input.value);
    const attachmentIds = [
      ...form.querySelectorAll<HTMLInputElement>(
        'input[type="checkbox"][data-group="attachment"]',
      ),
    ]
      .filter((input) => input.checked)
      .map((input) => input.value);
    const now = new Date().toISOString();
    const set: ReleaseSet = existing
      ? {
          ...existing,
          name,
          ruleConfigId: ruleId,
          versionRefs: versionIds.map((id) => {
            const kept = existing.versionRefs.find(
              (ref) => ref.versionId === id,
            );
            return kept ?? { versionId: id };
          }),
          attachmentIds,
        }
      : {
          id: `rel-${Date.now()}`,
          name,
          versionRefs: versionIds.map((id) => ({ versionId: id })),
          attachmentIds,
          ruleConfigId: ruleId,
          status: "draft",
          publishedAt: null,
          publishedSnapshot: [],
          createdAt: now,
          updatedAt: now,
        };
    this.store.upsertReleaseSet(set);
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

customElements.define("release-editor", ReleaseEditor);
