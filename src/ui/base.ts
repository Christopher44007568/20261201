import type { AppStore } from "../state/store.js";
import { getStore } from "../state/store.js";
import { sharedCss } from "./styles.js";

/** 组件基类：接入全局 Store 并在数据变化时自动重渲染。 */
export abstract class BaseComponent extends HTMLElement {
  protected readonly store: AppStore = getStore();
  private readonly onStoreChange = (): void => this.safeRender();

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = sharedCss;
    this.shadowRoot!.append(style);
  }

  connectedCallback(): void {
    this.store.addEventListener("store-change", this.onStoreChange);
    this.safeRender();
  }

  disconnectedCallback(): void {
    this.store.removeEventListener("store-change", this.onStoreChange);
  }

  /** 暴露给测试与外部调试使用的只读 Store 句柄。 */
  get appStore(): AppStore {
    return this.store;
  }

  private safeRender(): void {
    if (!this.shadowRoot) {
      return;
    }
    this.render();
  }

  protected abstract render(): void;

  protected el<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    attrs: Record<string, string> = {},
    ...children: (Node | string)[]
  ): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (key === "class") {
        node.className = value;
      } else if (key.startsWith("data-")) {
        node.dataset[key.slice(5)] = value;
      } else {
        node.setAttribute(key, value);
      }
    }
    node.append(...children);
    return node;
  }

  protected clearBody(styleElement: HTMLStyleElement): void {
    this.shadowRoot!.replaceChildren(styleElement);
  }

  protected get styleElement(): HTMLStyleElement {
    return this.shadowRoot!.querySelector("style")!;
  }
}
