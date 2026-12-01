import type { ReleaseSet } from "../types.js";
import { effectiveStatus, validateReleaseSet } from "../model/validate.js";
import { buildVersionMap } from "../model/ancestry.js";
import { BaseComponent } from "./base.js";
import "./issue-list.js";
import type { IssueList } from "./issue-list.js";

const STATUS_TEXT: Record<string, string> = {
  draft: "草稿",
  published: "已发布",
  invalid: "已失效",
};

/** 发布集合列表：展示状态、问题，并内联处理悬空版本的替代选择。 */
export class ReleasePanel extends BaseComponent {
  protected render(): void {
    const style = this.styleElement;
    this.shadowRoot!.replaceChildren(style);
    const { releaseSets, versions, attachments, ruleConfigs } =
      this.store.db;
    const versionMap = buildVersionMap(versions);

    const header = this.el(
      "div",
      { class: "row" },
      this.el("h2", {}, "发布集合"),
      this.el("span", { class: "spacer" }),
      this.#button("＋ 新建发布集合", "primary", () => this.#openEditor()),
    );
    this.shadowRoot!.append(header);

    if (releaseSets.length === 0) {
      this.shadowRoot!.append(
        this.el("p", { class: "muted" }, "暂无发布集合，点击右上角新建。"),
      );
      return;
    }

    for (const set of releaseSets) {
      const validation = validateReleaseSet(set, this.store.db);
      const status = effectiveStatus(set, this.store.db);
      const panel = this.el("section", { class: "panel" });
      const titleRow = this.el(
        "div",
        { class: "row" },
        this.el("strong", {}, set.name),
        this.el("span", { class: `badge ${status}` }, STATUS_TEXT[status]),
        this.el("span", { class: "spacer" }),
      );
      const rule = ruleConfigs.find((item) => item.id === set.ruleConfigId);
      titleRow.append(
        this.el(
          "span",
          { class: "muted" },
          `规则：${rule ? rule.name : set.ruleConfigId + "（已删除）"}`,
        ),
      );
      const publishBtn = this.#button(
        "发布",
        "primary",
        () => {
          try {
            this.store.publish(set.id);
          } catch (error) {
            window.alert((error as Error).message);
          }
        },
      );
      publishBtn.disabled = !validation.publishable;
      titleRow.append(
        publishBtn,
        this.#button("编辑", "", () => this.#openEditor(set.id)),
        this.#button("删除", "danger", () => {
          if (window.confirm(`确认删除发布集合「${set.name}」？`)) {
            this.store.deleteReleaseSet(set.id);
          }
        }),
      );
      panel.append(titleRow);

      if (set.publishedAt) {
        panel.append(
          this.el(
            "p",
            { class: "muted" },
            `发布时间：${new Date(set.publishedAt).toLocaleString()}`,
          ),
        );
      }

      panel.append(this.el("h3", {}, "版本选择"));
      const refTable = this.el("table");
      refTable.append(
        this.el(
          "thead",
          {},
          this.el(
            "tr",
            {},
            this.el("th", {}, "版本"),
            this.el("th", {}, "状态"),
            this.el("th", {}, "替代操作"),
          ),
        ),
      );
      const tbody = this.el("tbody");
      for (const ref of set.versionRefs) {
        const version = versionMap.get(ref.versionId);
        const tr = this.el("tr");
        tr.append(
          this.el(
            "td",
            {},
            version
              ? `${version.label}（${version.docId}）`
              : this.el(
                  "span",
                  { class: "danger-text mono" },
                  ref.versionId,
                ),
          ),
        );
        tr.append(
          version
            ? this.el("td", {}, this.el("span", { class: "badge published" }, "存活"))
            : this.el("td", {}, this.el("span", { class: "badge invalid" }, "已删除·失效")),
        );
        const actionCell = this.el("td");
        if (!version) {
          actionCell.append(this.#replacementPicker(set, ref.versionId));
        } else if (ref.replacedFrom) {
          actionCell.append(
            this.el(
              "span",
              { class: "muted" },
              `已替代 ${ref.replacedFrom}`,
            ),
          );
        }
        tr.append(actionCell);
        tbody.append(tr);
      }
      refTable.append(tbody);
      panel.append(refTable);

      const attachmentNames = set.attachmentIds.map((id) => {
        const attachment = attachments.find((item) => item.id === id);
        return attachment ? attachment.name : `${id}（已删除）`;
      });
      panel.append(
        this.el(
          "h3",
          {},
          `集合附件（${set.attachmentIds.length}）`,
        ),
        this.el(
          "p",
          { class: "muted" },
          attachmentNames.length ? attachmentNames.join("、") : "无",
        ),
      );

      const issueList = document.createElement("issue-list") as IssueList;
      issueList.validation = validation;
      panel.append(this.el("h3", {}, "校验结果"), issueList);
      this.shadowRoot!.append(panel);
    }
  }

  #replacementPicker(set: ReleaseSet, danglingId: string): HTMLElement {
    const wrapper = this.el("div", { class: "row" });
    const select = this.el("select") as HTMLSelectElement;
    select.append(this.el("option", { value: "" }, "选择替代版本…"));
    for (const version of this.store.db.versions) {
      const disabled = set.versionRefs.some(
        (ref) => ref.versionId === version.id,
      );
      const option = this.el(
        "option",
        { value: version.id },
        `${version.label}（${version.docId}）`,
      );
      if (disabled) {
        option.setAttribute("disabled", "");
      }
      select.append(option);
    }
    const applyBtn = this.#button("替换并恢复", "primary", () => {
      if (!select.value) {
        window.alert("请先选择一个替代版本。");
        return;
      }
      this.store.replaceVersionRef(set.id, danglingId, select.value);
    });
    applyBtn.disabled = true;
    select.addEventListener("change", () => {
      applyBtn.disabled = !select.value;
    });
    wrapper.append(select, applyBtn);
    return wrapper;
  }

  #openEditor(setId?: string): void {
    const dialog = document.createElement("release-editor") as HTMLElement & {
      setId: string | null;
    };
    dialog.setId = setId ?? null;
    document.body.append(dialog);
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

customElements.define("release-panel", ReleasePanel);
