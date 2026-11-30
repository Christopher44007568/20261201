import type { ImportedFragment } from "./types";
import { icon } from "./icons";
import type { Store, ToastMessage } from "./store";
import { versionRulesToText } from "./store";
import { escapeHtml } from "./util";

const overlay = (): HTMLElement =>
  document.querySelector<HTMLElement>("#overlay-root") as HTMLElement;

const toastRoot = (): HTMLElement =>
  document.querySelector<HTMLElement>("#toast-root") as HTMLElement;

export function closeModal(): void {
  const root = overlay();
  const backdrop = root.querySelector<HTMLElement>(".modal-backdrop");
  if (!backdrop) return;
  backdrop.classList.remove("is-visible");
  window.setTimeout(() => {
    root.innerHTML = "";
  }, 160);
}

function mountModal(markup: string): HTMLElement {
  const root = overlay();
  root.innerHTML = markup;
  const backdrop = root.querySelector<HTMLElement>(".modal-backdrop");
  requestAnimationFrame(() => backdrop?.classList.add("is-visible"));
  backdrop?.addEventListener("mousedown", (event) => {
    if (event.target === backdrop) closeModal();
  });
  return root;
}

function modalHeader(
  eyebrow: string,
  title: string,
  description: string,
): string {
  return `
    <header class="modal-head">
      <div>
        <span class="modal-eyebrow">${eyebrow}</span>
        <h2>${title}</h2>
        <p>${description}</p>
      </div>
      <button class="modal-close" data-modal-close aria-label="关闭">${icon("close", 18)}</button>
    </header>
  `;
}

function bindCloseButtons(root: HTMLElement): void {
  root.querySelectorAll<HTMLElement>("[data-modal-close]").forEach((button) => {
    button.addEventListener("click", closeModal);
  });
}

export function openImportModal(store: Store): void {
  const root = mountModal(`
    <div class="modal-backdrop">
      <section class="modal modal-import" role="dialog" aria-modal="true" aria-labelledby="import-title">
        ${modalHeader(
          "IMPORT FRAGMENTS",
          "导入 Markdown 片段",
          "文件只在当前浏览器中读取。可一次导入多个团队片段，原文将逐字保留。",
        )}
        <div class="modal-body import-body">
          <div class="field-row">
            <label class="field">
              <span>团队名称</span>
              <input id="import-team" type="text" value="新团队" placeholder="例如：数据平台" autocomplete="off" />
            </label>
            <label class="field">
              <span>单片段文件名</span>
              <input id="import-filename" type="text" value="fragment.md" placeholder="team-release.md" autocomplete="off" />
            </label>
          </div>
          <input id="markdown-files" class="visually-hidden" type="file" accept=".md,.markdown,text/markdown,text/plain" multiple />
          <button class="modal-dropzone" id="markdown-dropzone" type="button">
            <span class="dropzone-icon">${icon("upload", 22)}</span>
            <span class="dropzone-copy">
              <b>拖入 .md 文件，或点击选择</b>
              <small>支持多个文件 · 不经过网络</small>
            </span>
            <span class="dropzone-badge">LOCAL</span>
          </button>
          <div class="selected-files" id="selected-files" hidden></div>
          <div class="or-divider"><span>或者直接粘贴</span></div>
          <label class="field field-textarea">
            <span class="field-label-row">
              <span>Markdown 内容</span>
              <button type="button" class="inline-link" id="fill-example">填入示例</button>
            </span>
            <textarea id="import-markdown" rows="12" spellcheck="false" placeholder="## [1.9.0] - 2026-12-04&#10;### Added&#10;- 新功能说明 (#123) [depends: #120]"></textarea>
          </label>
          <div class="modal-error" id="import-error" role="alert"></div>
          <div class="local-assurance">
            ${icon("lock", 14)}
            <span><b>仅浏览器本地处理</b>不连接后端、模型 API、云存储或平台账号。</span>
          </div>
        </div>
        <footer class="modal-foot">
          <span class="modal-foot-hint">解析后在汇流板中确认去向</span>
          <div>
            <button class="button button-ghost" data-modal-close>取消</button>
            <button class="button button-primary" id="import-submit">${icon("upload", 15)}导入片段</button>
          </div>
        </footer>
      </section>
    </div>
  `);

  bindCloseButtons(root);
  const teamInput = root.querySelector<HTMLInputElement>("#import-team");
  const fileNameInput = root.querySelector<HTMLInputElement>("#import-filename");
  const fileInput = root.querySelector<HTMLInputElement>("#markdown-files");
  const dropzone = root.querySelector<HTMLElement>("#markdown-dropzone");
  const textarea = root.querySelector<HTMLTextAreaElement>("#import-markdown");
  const selectedFiles = root.querySelector<HTMLElement>("#selected-files");
  const error = root.querySelector<HTMLElement>("#import-error");
  const pendingFiles: ImportedFragment[] = [];

  const showError = (message: string): void => {
    if (!error) return;
    error.textContent = message;
    error.classList.add("is-visible");
  };

  const renderFiles = (): void => {
    if (!selectedFiles) return;
    selectedFiles.hidden = pendingFiles.length === 0;
    selectedFiles.innerHTML = pendingFiles
      .map(
        (file, index) => `
          <div class="selected-file">
            <span class="selected-file-icon">${icon("file", 15)}</span>
            <span><b>${escapeHtml(file.fileName)}</b><small>${file.markdown.split(/\r?\n/).length} 行 · 已读取</small></span>
            <button type="button" data-remove-file="${index}" aria-label="移除 ${escapeHtml(file.fileName)}">${icon("close", 13)}</button>
          </div>
        `,
      )
      .join("");
    selectedFiles
      .querySelectorAll<HTMLElement>("[data-remove-file]")
      .forEach((button) => {
        button.addEventListener("click", () => {
          pendingFiles.splice(Number(button.dataset.removeFile), 1);
          renderFiles();
        });
      });
  };

  const addFiles = async (files: FileList | File[]): Promise<void> => {
    const markdownFiles = [...files].filter(
      (file) =>
        file.name.endsWith(".md") ||
        file.name.endsWith(".markdown") ||
        file.type.startsWith("text/"),
    );
    if (markdownFiles.length !== files.length) {
      showError("已忽略非 Markdown 文件。");
    }
    const loaded = await Promise.all(
      markdownFiles.map(async (file) => ({
        fileName: file.name,
        team: "",
        markdown: await file.text(),
      })),
    );
    pendingFiles.push(...loaded);
    renderFiles();
  };

  dropzone?.addEventListener("click", () => fileInput?.click());
  fileInput?.addEventListener("change", () => {
    if (fileInput.files) void addFiles(fileInput.files);
    fileInput.value = "";
  });
  ["dragenter", "dragover"].forEach((eventName) => {
    dropzone?.addEventListener(eventName, (event) => {
      event.preventDefault();
      dropzone.classList.add("is-dragging");
    });
  });
  ["dragleave", "drop"].forEach((eventName) => {
    dropzone?.addEventListener(eventName, (event) => {
      event.preventDefault();
      dropzone.classList.remove("is-dragging");
    });
  });
  dropzone?.addEventListener("drop", (event) => {
    if (event.dataTransfer?.files) void addFiles(event.dataTransfer.files);
  });

  root.querySelector("#fill-example")?.addEventListener("click", () => {
    if (!textarea) return;
    textarea.value = `## [1.10.0] — 2026-12-11
### Added
- 新增审批流模板市场 (#501) [depends: #498]
- 提供模板版本对比与回滚 (#498)

## [1.9.0] — 2026-12-04
### Fixed
- 修复批量导出任务卡在排队状态 (#499)`;
    if (fileNameInput) fileNameInput.value = "workflow-team.md";
    textarea.focus();
  });

  root.querySelector("#import-submit")?.addEventListener("click", () => {
    const team = teamInput?.value.trim() || "新团队";
    if (pendingFiles.length > 0) {
      const fragments = pendingFiles.map((file) => ({ ...file, team }));
      const result = store.importFragments(fragments);
      if (result.ok) closeModal();
      else showError(result.message);
      return;
    }
    const markdown = textarea?.value.trim() ?? "";
    if (!markdown) {
      showError("请选择 Markdown 文件，或粘贴片段内容。");
      textarea?.focus();
      return;
    }
    if (!markdown.startsWith("#") && !markdown.includes("## ")) {
      showError("未找到版本标题。片段需要包含 ## [版本号] 标题。");
      return;
    }
    const fragment: ImportedFragment = {
      team,
      fileName: fileNameInput?.value.trim() || "fragment.md",
      markdown,
    };
    const result = store.importFragments([fragment]);
    if (result.ok) closeModal();
    else showError(result.message);
  });

  requestAnimationFrame(() => teamInput?.focus());
}

export function openRulesModal(store: Store): void {
  const state = store.getState();
  const root = mountModal(`
    <div class="modal-backdrop">
      <section class="modal modal-rules" role="dialog" aria-modal="true" aria-labelledby="rules-title">
        ${modalHeader(
          "VERSION RULES",
          "版本规则",
          "每一行代表一个发布版本。列表顺序即发布顺序，必须是版本号与日期都从新到旧。",
        )}
        <div class="modal-body rules-body">
          <div class="rule-format">
            <div class="rule-format-head">
              <b>${icon("edit", 14)}规则格式</b>
              <span>版本号 | 发布日期 | 状态</span>
            </div>
            <code>1.9.0 | 2026-12-04 | 预发布</code>
          </div>
          <label class="field field-textarea">
            <span>当前版本序列</span>
            <textarea id="version-rules" rows="10" spellcheck="false">${escapeHtml(versionRulesToText(state.versions))}</textarea>
          </label>
          <div class="rules-checks">
            <span>${icon("check", 12)}SemVer 严格降序</span>
            <span>${icon("check", 12)}发布日期不得倒挂</span>
            <span>${icon("check", 12)}重复版本阻止应用</span>
          </div>
          <div class="modal-error" id="rules-error" role="alert"></div>
        </div>
        <footer class="modal-foot">
          <span class="modal-foot-hint">写入规则本身也是一项批次编辑</span>
          <div>
            <button class="button button-ghost" data-modal-close>取消</button>
            <button class="button button-primary" id="rules-submit">${icon("layers", 15)}写入规则</button>
          </div>
        </footer>
      </section>
    </div>
  `);

  bindCloseButtons(root);
  const textarea = root.querySelector<HTMLTextAreaElement>("#version-rules");
  const error = root.querySelector<HTMLElement>("#rules-error");
  root.querySelector("#rules-submit")?.addEventListener("click", () => {
    const value = textarea?.value.trim() ?? "";
    if (!value) {
      if (error) {
        error.textContent = "至少需要一个版本规则。";
        error.classList.add("is-visible");
      }
      return;
    }
    const result = store.replaceVersionRules(value);
    if (result.ok) closeModal();
    else if (error) {
      error.textContent = result.message;
      error.classList.add("is-visible");
    }
  });
  requestAnimationFrame(() => textarea?.focus());
}

export function showToast(toast: ToastMessage): void {
  const root = toastRoot();
  if (toast.kind !== "error") {
    root.querySelectorAll(".toast-error").forEach((element) => element.remove());
  }
  root
    .querySelectorAll(`.toast-${toast.kind}`)
    .forEach((element) => element.remove());
  const element = document.createElement("div");
  element.className = `toast toast-${toast.kind}`;
  const toastIcon =
    toast.kind === "success"
      ? icon("check", 17)
      : toast.kind === "error"
        ? icon("warning", 17)
        : icon("spark", 17);
  element.innerHTML = `
    <span class="toast-icon">${toastIcon}</span>
    <span class="toast-copy">
      <b>${escapeHtml(toast.title)}</b>
      ${toast.detail ? `<small>${escapeHtml(toast.detail)}</small>` : ""}
    </span>
    <button class="toast-close" aria-label="关闭提示">${icon("close", 13)}</button>
  `;
  root.append(element);
  const remove = (): void => {
    element.classList.remove("is-visible");
    window.setTimeout(() => element.remove(), 220);
  };
  element.querySelector(".toast-close")?.addEventListener("click", remove);
  requestAnimationFrame(() => element.classList.add("is-visible"));
  window.setTimeout(remove, toast.kind === "error" ? 6500 : 4600);
  const extra = [...root.querySelectorAll(".toast")];
  if (extra.length > 3) extra[0]?.remove();
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.append(textarea);
    textarea.select();
    const copied = document.execCommand("copy");
    textarea.remove();
    return copied;
  }
}

export function downloadMarkdown(markdown: string): void {
  const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
  const href = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = "CHANGELOG.md";
  anchor.click();
  URL.revokeObjectURL(href);
}
