import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { appStore, AppStore } from './app-store.js';

/** 让 Lit 组件响应 AppStore 变化的控制器。 */
export class StoreController implements ReactiveController {
  private readonly host: ReactiveControllerHost;
  private readonly store: AppStore;
  private unsubscribe: (() => void) | null = null;

  constructor(host: ReactiveControllerHost, store: AppStore = appStore) {
    this.host = host;
    this.store = store;
    host.addController(this);
  }

  hostConnected(): void {
    this.unsubscribe = this.store.subscribe(() => this.host.requestUpdate());
  }

  hostDisconnected(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
  }

  get state(): AppStore {
    return this.store;
  }
}
