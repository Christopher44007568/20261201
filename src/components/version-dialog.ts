import { versionFromText } from "../store";
import { replacementVersion } from "../data";
import { versionFromPdf } from "../pdf";
import type { AttachmentVersion, SourceRecord } from "../types";
import { escapeHtml, formatImportedAt, icon } from "../utils";

export class VersionDialog extends HTMLElement {
  private source?: SourceRecord;
  private currentVersion?: AttachmentVersion;
  private pendingVersion?: AttachmentVersion;
  private error = "";
  private loading = false;

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.shadowRoot?.addEventListener("click", (event) => {
      const target = (event.target as Element).closest<HTMLElement>(
        "[data-action]",
      );
      if (!target) return;
      const action = target.dataset.action;
      if (action === "close") this.close();
      if (action === "sample") {
        this.emitConfirm(this.buildSampleVersion());
      }
      if (action === "upload") {
        this.shadowRoot
          ?.querySelector<HTMLInputElement>("#file-input")
          ?.click();
      }
      if (action === "confirm" && this.pendingVersion) {
        this.emitConfirm(this.pendingVersion);
      }
    });
    this.shadowRoot?.addEventListener("change", (event) => {
      const input = event.target as HTMLInputElement;
      if (input.id !== "file-input") return;
      const file = input.files?.[0];
      if (file) void this.readFile(file);
    });
    this.shadowRoot?.addEventListener("keydown", (event) => {
      if ((event as KeyboardEvent).key === "Escape") this.close();
    });
  }

  open(source: SourceRecord, currentVersion: AttachmentVersion): void {
    this.source = source;
    this.currentVersion = currentVersion;
    this.pendingVersion = undefined;
    this.error = "";
    this.loading = false;
    this.render();
    this.setAttribute("open", "");
    this.shadowRoot?.querySelector<HTMLElement>("[data-action='close']")?.focus();
  }

  close(): void {
    this.removeAttribute("open");
    this.shadowRoot!.innerHTML = "";
  }

  private emitConfirm(version: AttachmentVersion): void {
    this.dispatchEvent(
      new CustomEvent("version-confirm", {
        bubbles: true,
        composed: true,
        detail: { version },
      }),
    );
    this.close();
  }

  private async readFile(file: File): Promise<void> {
    this.error = "";
    const isPdf = /\.pdf$/i.test(file.name);
    const isText = /\.(txt|md|markdown)$/i.test(file.name);
    if (!isPdf && !isText) {
      this.error = "当前支持 PDF、TXT 与 Markdown 附件。文件只在本机解析，不会上传。";
      this.render();
      return;
    }
    this.loading = true;
    this.render();
    try {
      const nextVersionNumber =
        Number(this.currentVersion?.label.match(/^v(\d+)/)?.[1] ?? 1) + 1;
      if (isPdf) {
        this.pendingVersion = {
          ...(await versionFromPdf(file)),
          label: `v${nextVersionNumber} · 本地 PDF`,
        };
      } else {
        const text = await file.text();
        if (!text.trim()) throw new Error("文件内容为空");
        this.pendingVersion = {
          ...versionFromText(file.name, text, file.size),
          label: `v${nextVersionNumber} · 本地导入`,
        };
      }
      this.loading = false;
      this.render();
    } catch (error) {
      this.loading = false;
      this.error =
        error instanceof Error ? error.message : "无法读取这个本地文件。";
      this.render();
    }
  }

  private buildSampleVersion(): AttachmentVersion {
    if (!this.source || !this.currentVersion) {
      return replacementVersion();
    }
    if (this.source.id === "source-archive") return replacementVersion();
    const versionNumber =
      Number(this.currentVersion.label.match(/^v(\d+)/)?.[1] ?? 1) + 1;
    return {
      ...structuredClone(this.currentVersion),
      id: `sample-${this.source.id}-${Date.now()}`,
      label: `v${versionNumber} · 示例修订`,
      fileName: this.currentVersion.fileName.replace(
        /(\.[^.]+)$/,
        "_新版$1",
      ),
      importedAt: new Date().toISOString().slice(0, 10),
      pageCount: this.currentVersion.pageCount,
      pages: this.currentVersion.pages.map((item) => ({
        ...item,
        number: item.number + 4,
      })),
      sections: this.currentVersion.sections.map((section) => ({
        ...section,
        id: `${section.id}-sample`,
        pageNumber: section.pageNumber + 4,
      })),
    };
  }

  private render(): void {
    if (!this.source || !this.currentVersion) return;
    const sample = this.buildSampleVersion();
    this.shadowRoot!.innerHTML = `
      <style>
        :host { display: none; }
        :host([open]) { display: block; }
        * { box-sizing: border-box; }
        .backdrop {
          position: fixed;
          z-index: 100;
          inset: 0;
          display: grid;
          place-items: center;
          padding: 20px;
          background: rgb(33 37 30 / 38%);
          backdrop-filter: blur(4px);
          animation: fade 140ms ease;
        }
        .dialog {
          width: min(560px, 100%);
          overflow: hidden;
          border: 1px solid #d8d3c4;
          border-radius: 11px;
          background: #fbfaf6;
          box-shadow: 0 28px 80px rgb(27 31 25 / 24%);
          animation: rise 170ms ease;
          outline: none;
        }
        .head {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 20px;
          padding: 22px 24px 18px;
          border-bottom: 1px solid #e7e3d8;
        }
        .kicker {
          margin-bottom: 5px;
          color: #8c8f84;
          font: 700 9px/1.4 "IBM Plex Sans", "PingFang SC", sans-serif;
          letter-spacing: 0.12em;
        }
        h2 {
          margin: 0;
          color: #292e27;
          font: 650 20px/1.4 "Noto Serif SC", "Songti SC", serif;
        }
        .close {
          display: grid;
          flex: 0 0 auto;
          width: 28px;
          height: 28px;
          place-items: center;
          border: 1px solid #e2ded4;
          border-radius: 50%;
          color: #7f8379;
          background: #fffefb;
          cursor: pointer;
        }
        .body { padding: 20px 24px 22px; }
        .current {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 11px 12px;
          border: 1px solid #e2ded3;
          border-radius: 7px;
          background: #f4f2eb;
        }
        .file-icon {
          display: grid;
          width: 31px;
          height: 34px;
          place-items: center;
          border: 1px solid #d8d9ce;
          border-radius: 4px;
          color: #52705a;
          background: #fffefb;
        }
        .current-copy { min-width: 0; flex: 1; }
        .current-name {
          overflow: hidden;
          color: #454a42;
          font: 600 11px/1.4 "IBM Plex Sans", "PingFang SC", sans-serif;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .current-meta {
          margin-top: 3px;
          color: #90948a;
          font: 9px/1.4 "IBM Plex Sans", "PingFang SC", sans-serif;
        }
        .arrow {
          color: #a1a399;
          font: 13px/1 "IBM Plex Sans", sans-serif;
        }
        .choice-label {
          margin: 18px 0 8px;
          color: #7c8076;
          font: 700 9px/1.4 "IBM Plex Sans", "PingFang SC", sans-serif;
          letter-spacing: 0.08em;
        }
        .sample-card {
          display: flex;
          align-items: center;
          gap: 12px;
          width: 100%;
          padding: 13px;
          border: 1px solid #cfd9cc;
          border-radius: 7px;
          color: #364b3c;
          background: #f4f8f1;
          text-align: left;
          cursor: pointer;
        }
        .sample-card:hover { border-color: #94ab96; background: #eff5eb; }
        .sample-icon {
          display: grid;
          flex: 0 0 auto;
          width: 34px;
          height: 34px;
          place-items: center;
          border-radius: 50%;
          color: #47634d;
          background: #dfeadd;
        }
        .sample-title {
          font: 650 11px/1.4 "IBM Plex Sans", "PingFang SC", sans-serif;
        }
        .sample-meta {
          margin-top: 3px;
          color: #7d897a;
          font: 9px/1.5 "IBM Plex Sans", "PingFang SC", sans-serif;
        }
        .sample-arrow { margin-left: auto; color: #738473; }
        .or {
          display: flex;
          align-items: center;
          gap: 10px;
          margin: 12px 0;
          color: #a5a69d;
          font: 8px/1 "IBM Plex Sans", "PingFang SC", sans-serif;
        }
        .or::before, .or::after {
          flex: 1;
          height: 1px;
          background: #e9e5db;
          content: "";
        }
        .upload {
          display: flex;
          align-items: center;
          gap: 12px;
          width: 100%;
          padding: 13px;
          border: 1px dashed #d6d2c3;
          border-radius: 7px;
          color: #5d6259;
          background: #fffefb;
          text-align: left;
          cursor: pointer;
        }
        .upload:hover { border-color: #9bac9c; background: #fbfcf8; }
        .upload small {
          display: block;
          margin-top: 3px;
          color: #999c92;
          font-size: 9px;
          line-height: 1.5;
        }
        .upload-icon {
          display: grid;
          flex: 0 0 auto;
          width: 34px;
          height: 34px;
          place-items: center;
          border: 1px solid #e1ddd2;
          border-radius: 6px;
          color: #788176;
          background: #f5f3ed;
        }
        .pending {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-top: 10px;
          padding: 9px 10px;
          border: 1px solid #cfddcb;
          border-radius: 5px;
          color: #49624e;
          background: #f1f6ee;
          font: 10px/1.5 "IBM Plex Sans", "PingFang SC", sans-serif;
        }
        .pending button { margin-left: auto; }
        .confirm {
          padding: 6px 10px;
          border: 1px solid #38553f;
          border-radius: 4px;
          color: #fff;
          background: #3f6448;
          font-size: 9px;
          cursor: pointer;
        }
        .error {
          margin-top: 10px;
          padding: 9px 10px;
          border: 1px solid #e3bea9;
          border-radius: 5px;
          color: #92502f;
          background: #fbede5;
          font: 9px/1.6 "IBM Plex Sans", "PingFang SC", sans-serif;
        }
        .notice {
          display: flex;
          align-items: flex-start;
          gap: 8px;
          margin-top: 16px;
          padding: 11px 12px;
          border: 1px solid #ecd7aa;
          border-radius: 6px;
          color: #805d29;
          background: #fcf5e6;
          font: 9px/1.65 "IBM Plex Sans", "PingFang SC", sans-serif;
        }
        .notice strong { color: #6e4c19; }
        .foot {
          display: flex;
          justify-content: flex-end;
          gap: 8px;
          padding: 13px 24px;
          border-top: 1px solid #e7e3d8;
          background: #f7f5ef;
        }
        .cancel {
          height: 31px;
          padding: 0 13px;
          border: 1px solid #d9d5c9;
          border-radius: 5px;
          color: #6d7167;
          background: #fffefb;
          font: 10px/1 "IBM Plex Sans", "PingFang SC", sans-serif;
          cursor: pointer;
        }
        input[type="file"] { display: none; }
        @keyframes fade { from { opacity: 0; } }
        @keyframes rise { from { opacity: 0; transform: translateY(8px) scale(.99); } }
      </style>
      <div class="backdrop">
        <section class="dialog" role="dialog" aria-modal="true" aria-labelledby="version-title">
          <header class="head">
            <div>
              <div class="kicker">ATTACHMENT VERSION</div>
              <h2 id="version-title">更换附件版本</h2>
            </div>
            <button class="close" data-action="close" aria-label="关闭">${icon("close", 13)}</button>
          </header>
          <div class="body">
            <div class="current">
              <span class="file-icon">${icon("file", 15)}</span>
              <span class="current-copy">
                <div class="current-name">${escapeHtml(this.currentVersion.fileName)}</div>
                <div class="current-meta">${escapeHtml(this.currentVersion.label)} · ${this.currentVersion.pageCount} 页 · ${formatImportedAt(this.currentVersion.importedAt)}</div>
              </span>
              <span class="arrow">→</span>
            </div>
            <div class="choice-label">选择新版本</div>
            <button class="sample-card" data-action="sample">
              <span class="sample-icon">${icon("file", 16)}</span>
              <span>
                <div class="sample-title">载入示例再版</div>
                <div class="sample-meta">${escapeHtml(sample.fileName)} · ${sample.pageCount} 页 · ${escapeHtml(sample.sizeLabel)}</div>
              </span>
              <span class="sample-arrow">${icon("arrow", 14)}</span>
            </button>
            <div class="or">或者从本机导入</div>
            <button class="upload" data-action="upload">
              <span class="upload-icon">${icon("plus", 16)}</span>
              <span>
                选择 PDF / TXT / Markdown 文件
                <small>PDF 在浏览器本地解析页码；文本可用换页符（\\f）分页。</small>
              </span>
            </button>
            <input id="file-input" type="file" accept=".pdf,.txt,.md,.markdown,application/pdf,text/plain,text/markdown" />
            ${
              this.loading
                ? '<div class="pending">正在读取本地附件…</div>'
                : ""
            }
            ${
              this.pendingVersion
                ? `<div class="pending">
                    ${icon("check", 12)}
                    ${escapeHtml(this.pendingVersion.fileName)} · 已识别 ${this.pendingVersion.pageCount} 页
                    <button class="confirm" data-action="confirm">使用此版本</button>
                  </div>`
                : ""
            }
            ${this.error ? `<div class="error">${escapeHtml(this.error)}</div>` : ""}
            <div class="notice">
              ${icon("alert", 14)}
              <span><strong>页码引用将进入待复核。</strong> 旧页码不会自动映射到新版；章节定位只有在同名标签仍存在时才保持有效。</span>
            </div>
          </div>
          <footer class="foot">
            <button class="cancel" data-action="close">取消</button>
          </footer>
        </section>
      </div>
    `;
  }
}

customElements.define("version-dialog", VersionDialog);
