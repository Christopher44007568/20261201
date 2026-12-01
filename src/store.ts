export interface FileSnapshot {
  name: string;
  content: string;
  sha256: string;
  byteLength: number;
}

function toBytes(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", toBytes(text) as BufferSource);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function bytesEqual(a: string, b: string): boolean {
  const ba = toBytes(a);
  const bb = toBytes(b);
  if (ba.length !== bb.length) return false;
  for (let i = 0; i < ba.length; i++) {
    if (ba[i] !== bb[i]) return false;
  }
  return true;
}

const STORAGE_KEY = "batch-converter:virtual-file";

export class VirtualFileStore {
  private original: FileSnapshot | null = null;
  private current: FileSnapshot | null = null;

  async loadOriginal(name: string, content: string): Promise<FileSnapshot> {
    this.original = await this.snapshot(name, content);
    this.current = this.original;
    this.persist();
    return this.original;
  }

  async writeConverted(content: string): Promise<FileSnapshot> {
    if (!this.original) throw new Error("尚未加载原始文件");
    this.current = await this.snapshot(this.original.name, content);
    this.persist();
    return this.current;
  }

  async rollback(): Promise<{ restored: FileSnapshot; byteIdentical: boolean }> {
    if (!this.original) throw new Error("尚未加载原始文件");
    const restored = await this.snapshot(this.original.name, this.original.content);
    const byteIdentical =
      bytesEqual(restored.content, this.original.content) && restored.sha256 === this.original.sha256;
    this.current = restored;
    this.persist();
    return { restored, byteIdentical };
  }

  getOriginal(): FileSnapshot | null {
    return this.original;
  }

  getCurrent(): FileSnapshot | null {
    return this.current;
  }

  async restoreFromStorage(): Promise<boolean> {
    if (typeof localStorage === "undefined") return false;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    try {
      const data = JSON.parse(raw) as { original: FileSnapshot; current: FileSnapshot };
      const originalHash = await sha256Hex(data.original.content);
      if (originalHash !== data.original.sha256) return false;
      this.original = data.original;
      this.current = data.current;
      return true;
    } catch {
      return false;
    }
  }

  private async snapshot(name: string, content: string): Promise<FileSnapshot> {
    return {
      name,
      content,
      sha256: await sha256Hex(content),
      byteLength: toBytes(content).length,
    };
  }

  private persist(): void {
    if (typeof localStorage === "undefined") return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ original: this.original, current: this.current }));
    } catch {
      /* 存储不可用时静默降级为纯内存模式 */
    }
  }
}
