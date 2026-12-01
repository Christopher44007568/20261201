import { describe, expect, it } from "vitest";
import { createZipBlob, sanitizeZipPath } from "../src/zip";

describe("zip writer", () => {
  it("sanitizes unsafe paths", () => {
    expect(sanitizeZipPath("../folder\\\\note.txt")).toBe("folder/note.txt");
    expect(sanitizeZipPath("../../")).toBe("untitled.txt");
  });

  it("writes a ZIP end record for the confirmed entries only", async () => {
    const blob = createZipBlob([
      { path: "a.txt", content: "alpha" },
      { path: "nested/b.md", content: "beta" },
    ]);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const view = new DataView(bytes.buffer);
    const endOffset = bytes.length - 22;

    expect(blob.type).toBe("application/zip");
    expect(view.getUint32(endOffset, true)).toBe(0x06054b50);
    expect(view.getUint16(endOffset + 8, true)).toBe(2);
    expect(view.getUint16(endOffset + 10, true)).toBe(2);
  });
});
