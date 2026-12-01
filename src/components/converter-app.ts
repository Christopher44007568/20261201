import { applyPlan, buildPlan } from "../migration.js";
import { parseConfig, dumpConfig } from "../yaml.js";
import { validateConfig } from "../validator.js";
import { VirtualFileStore } from "../store.js";
import type { PlanOp, ValidationReport } from "../types.js";
import "./plan-viewer.js";
import type { PlanViewer } from "./plan-viewer.js";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const template = `
  <div class="layout">
    <section class="panel">
      <h2>1. 旧版配置输入（YAML / JSON）</h2>
      <div class="toolbar">
        <button id="load-sample">加载内置样例</button>
        <label class="file-btn">上传文件<input type="file" id="file-input" accept=".yaml,.yml,.json" hidden /></label>
        <button id="build-plan">生成变更计划</button>
      </div>
      <textarea id="input" spellcheck="false" placeholder="粘贴旧版 YAML 或 JSON 配置…"></textarea>
    </section>
    <section class="panel">
      <h2>2. 审阅变更计划</h2>
      <plan-viewer id="plan"></plan-viewer>
      <div class="toolbar">
        <button id="apply" disabled>执行转换</button>
        <button id="rollback" disabled>回滚到原文件</button>
        <button id="download" disabled>下载当前文件</button>
      </div>
    </section>
    <section class="panel">
      <h2>3. 转换结果与校验</h2>
      <div id="status" class="status"></div>
      <div id="validation" class="validation"></div>
      <textarea id="output" spellcheck="false" readonly placeholder="转换结果将显示在这里…"></textarea>
    </section>
  </div>
`;

export class ConverterApp extends HTMLElement {
  private store = new VirtualFileStore();
  private ops: PlanOp[] = [];

  connectedCallback(): void {
    this.innerHTML = template;
    this.bind();
    void this.store.restoreFromStorage().then((restored) => {
      if (restored) this.refreshStatus();
    });
  }

  private $(selector: string): HTMLElement {
    const el = this.querySelector(selector);
    if (!el) throw new Error(`缺少元素 ${selector}`);
    return el as HTMLElement;
  }

  private bind(): void {
    this.$("#load-sample").addEventListener("click", () => void this.loadSample());
    this.$("#file-input").addEventListener("change", (event) => void this.loadUpload(event));
    this.$("#build-plan").addEventListener("click", () => this.buildPlan());
    this.$("#apply").addEventListener("click", () => void this.apply());
    this.$("#rollback").addEventListener("click", () => void this.rollback());
    this.$("#download").addEventListener("click", () => this.download());
    this.$("#plan").addEventListener("plan-change", (event) => {
      this.ops = (event as CustomEvent<PlanOp[]>).detail;
    });
  }

  private get inputText(): string {
    return (this.$("#input") as HTMLTextAreaElement).value;
  }

  private setOutput(text: string): void {
    (this.$("#output") as HTMLTextAreaElement).value = text;
  }

  private async loadSample(): Promise<void> {
    const response = await fetch("samples/legacy-batch.yaml");
    const text = await response.text();
    (this.$("#input") as HTMLTextAreaElement).value = text;
    await this.store.loadOriginal("legacy-batch.yaml", text);
    this.setOutput("");
    this.refreshStatus();
  }

  private async loadUpload(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const text = await file.text();
    (this.$("#input") as HTMLTextAreaElement).value = text;
    await this.store.loadOriginal(file.name, text);
    this.setOutput("");
    this.refreshStatus();
  }

  private buildPlan(): void {
    try {
      const parsed = parseConfig(this.inputText);
      this.ops = buildPlan(parsed);
      (this.$("#plan") as PlanViewer).plan = this.ops;
      (this.$("#apply") as HTMLButtonElement).disabled = this.ops.length === 0;
      if (this.ops.length === 0) {
        this.showValidation({ ok: false, issues: [{ level: "error", path: "", message: "未识别到可迁移的旧版字段" }] });
      }
    } catch (error) {
      this.showValidation({
        ok: false,
        issues: [{ level: "error", path: "", message: `解析失败：${(error as Error).message}` }],
      });
    }
  }

  private async apply(): Promise<void> {
    try {
      if (!this.store.getOriginal()) {
        await this.store.loadOriginal("input.yaml", this.inputText);
      }
      const parsed = parseConfig(this.inputText);
      const converted = applyPlan(parsed, this.ops);
      const yamlText = dumpConfig(converted);
      await this.store.writeConverted(yamlText);

      const reparsed = parseConfig(yamlText);
      const report = validateConfig(reparsed);
      this.setOutput(yamlText);
      this.showValidation(report);
      (this.$("#rollback") as HTMLButtonElement).disabled = false;
      (this.$("#download") as HTMLButtonElement).disabled = false;
      this.refreshStatus();
    } catch (error) {
      this.showValidation({
        ok: false,
        issues: [{ level: "error", path: "", message: `转换失败：${(error as Error).message}` }],
      });
    }
  }

  private async rollback(): Promise<void> {
    const { restored, byteIdentical } = await this.store.rollback();
    this.setOutput(restored.content);
    this.refreshStatus();
    const status = this.$("#status");
    status.innerHTML += `
      <div class="rollback ${byteIdentical ? "ok" : "fail"}">
        回滚完成：恢复原文件 <code>${escapeHtml(restored.name)}</code>（${restored.byteLength} 字节），
        SHA-256 <code>${restored.sha256.slice(0, 16)}…</code>，
        与原始文件逐字节比对：${byteIdentical ? "<strong>一致 ✓</strong>" : "<strong>不一致 ✗</strong>"}
      </div>`;
  }

  private download(): void {
    const current = this.store.getCurrent();
    const text = this.store.getCurrent()?.content ?? "";
    if (!text) return;
    const blob = new Blob([text], { type: "text/yaml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = current?.name.replace(/\.(yaml|yml|json)$/i, "") + ".v2.yaml";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  private refreshStatus(): void {
    const original = this.store.getOriginal();
    const current = this.store.getCurrent();
    const lines: string[] = [];
    if (original) {
      lines.push(
        `<div>原始文件：<code>${escapeHtml(original.name)}</code> ${original.byteLength} 字节，SHA-256 <code>${original.sha256.slice(0, 16)}…</code></div>`,
      );
    }
    if (current && current.sha256 !== original?.sha256) {
      lines.push(
        `<div>当前文件：${current.byteLength} 字节，SHA-256 <code>${current.sha256.slice(0, 16)}…</code></div>`,
      );
    }
    this.$("#status").innerHTML = lines.join("");
  }

  private showValidation(report: ValidationReport): void {
    const box = this.$("#validation");
    if (report.issues.length === 0) {
      box.innerHTML = `<div class="ok">内置校验器重新读取结果：通过 ✓（无错误、无警告）</div>`;
      return;
    }
    box.innerHTML = report.issues
      .map(
        (issue) =>
          `<div class="issue ${issue.level}">[${issue.level === "error" ? "错误" : "警告"}] ` +
          `${issue.path ? `<code>${escapeHtml(issue.path)}</code> ` : ""}${escapeHtml(issue.message)}</div>`,
      )
      .join("");
  }
}

customElements.define("converter-app", ConverterApp);
