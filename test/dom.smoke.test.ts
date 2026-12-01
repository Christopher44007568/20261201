import { test, before } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";

/**
 * 浏览器环境冒烟测试：在 jsdom 中注册全部 Web Components，
 * 模拟“删除版本 → 集合失效 → 选择替代版本 → 恢复发布”的验收路径。
 */

const dom = new JSDOM("<!doctype html><html><body><div id='app'></div></body></html>", {
  url: "http://localhost/",
});

before(async () => {
  const { window } = dom;
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Event: window.Event,
    EventTarget: window.EventTarget,
    customElements: window.customElements,
    localStorage: window.localStorage,
    FileReader: window.FileReader,
    Blob: window.Blob,
    URL: window.URL,
  });
  await import("../src/main.js");
  await window.customElements.whenDefined("app-shell");
  const app = window.document.querySelector("#app");
  app!.append(window.document.createElement("app-shell"));
});

test("app-shell 挂载并渲染发布集合面板", () => {
  const shell = dom.window.document.querySelector("app-shell")!;
  assert.ok(shell.shadowRoot);
  const panel = shell.shadowRoot!.querySelector("release-panel");
  assert.ok(panel);
  assert.ok(panel!.shadowRoot!.textContent!.includes("发布集合"));
});

test("初始状态下合规集合展示可发布徽章", () => {
  const shell = dom.window.document.querySelector("app-shell")!;
  const panel = shell.shadowRoot!.querySelector("release-panel")!;
  const issueLists = panel.shadowRoot!.querySelectorAll("issue-list");
  const first = issueLists[0] as HTMLElement;
  assert.ok(first.shadowRoot!.textContent!.includes("可发布"));
  assert.ok(!panel.shadowRoot!.textContent!.includes("已删除·失效"));
});

test("删除被引用版本后，集合出现失效标记与替换选择器", () => {
  const { store } = getStoreHandle();
  store.deleteVersion("a3");
  const shell = dom.window.document.querySelector("app-shell")!;
  const panel = shell.shadowRoot!.querySelector("release-panel")!;
  const text = panel.shadowRoot!.textContent!;
  assert.ok(text.includes("已失效"));
  assert.ok(text.includes("已删除·失效"));
  assert.ok(panel.shadowRoot!.querySelector("select"));
  const publishButton = [
    ...panel.shadowRoot!.querySelectorAll("button"),
  ].find((button) => button.textContent === "发布") as HTMLButtonElement;
  assert.equal(publishButton.disabled, true);
});

test("选择替代版本后集合恢复可发布", () => {
  const { store } = getStoreHandle();
  store.replaceVersionRef("rel-ok", "a3", "a2");
  const shell = dom.window.document.querySelector("app-shell")!;
  const panel = shell.shadowRoot!.querySelector("release-panel")!;
  const text = panel.shadowRoot!.textContent!;
  assert.ok(!text.includes("已失效"));
  const issueLists = panel.shadowRoot!.querySelectorAll("issue-list");
  const first = issueLists[0] as HTMLElement;
  assert.ok(first.shadowRoot!.textContent!.includes("可发布"));
  assert.ok(text.includes("已替代 a3"));
});

function getStoreHandle(): {
  store: import("../src/state/store.js").AppStore;
} {
  return {
    store: (
      dom.window.document.querySelector("app-shell") as unknown as {
        appStore: import("../src/state/store.js").AppStore;
      }
    ).appStore,
  };
}
