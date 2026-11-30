import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import type { AttachmentPage, AttachmentVersion, SectionTag } from "./types";

const isCjk = (character: string): boolean =>
  /[\u3000-\u303f\u3400-\u9fff\uff00-\uffef]/.test(character);

const joinTextItems = (
  items: Array<{ str: string; hasEOL?: boolean }>,
): string => {
  let text = "";
  let previous = "";
  for (const item of items) {
    if (!item.str) continue;
    if (
      text &&
      !text.endsWith("\n") &&
      !previous.endsWith(" ") &&
      !item.str.startsWith(" ") &&
      !(isCjk(previous) && isCjk(item.str[0] ?? ""))
    ) {
      text += " ";
    }
    text += item.str;
    if (item.hasEOL) text += "\n";
    previous = item.str;
  }
  return text
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
};

const linesToParagraphs = (text: string, heading: string | undefined): string[] => {
  const lines = text
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  if (heading && lines[0] === heading) lines.shift();
  if (lines.length <= 1) return lines;

  const paragraphs: string[] = [];
  let current = "";
  for (const line of lines) {
    const shouldBreak =
      current.length > 120 &&
      /[。！？.!?”」』]$/.test(current.trim());
    if (shouldBreak || (!current && line.length < 18)) {
      if (current) paragraphs.push(current);
      current = line;
    } else {
      current += line;
    }
  }
  if (current) paragraphs.push(current);
  return paragraphs;
};

const detectHeading = (text: string): string | undefined => {
  const firstLine = text.split("\n")[0]?.trim() ?? "";
  return firstLine.length > 0 &&
    firstLine.length <= 48 &&
    !/[。；，,.!?！？]$/.test(firstLine)
    ? firstLine
    : undefined;
};

const detectSections = (pages: AttachmentPage[]): SectionTag[] =>
  pages.flatMap((page) => {
    const heading = page.heading ?? "";
    return /^(第[一二三四五六七八九十百0-9]+[章节]|[一二三四五六七八九十]+[、.．])/.test(
      heading,
    )
      ? [
          {
            id: `pdf-section-${page.number}-${heading.slice(0, 12)}`,
            label: heading,
            pageNumber: page.number,
          },
        ]
      : [];
  });

export const versionFromPdf = async (file: File): Promise<AttachmentVersion> => {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const data = new Uint8Array(await file.arrayBuffer());
  const document = await pdfjs.getDocument({ data }).promise;
  const pages: AttachmentPage[] = [];

  for (let number = 1; number <= document.numPages; number += 1) {
    const pdfPage = await document.getPage(number);
    const content = await pdfPage.getTextContent();
    const items = content.items
      .filter(
        (item): item is typeof item & { str: string } => "str" in item,
      )
      .map((item) => ({
        str: item.str,
        hasEOL: "hasEOL" in item ? item.hasEOL : false,
      }));
    const text = joinTextItems(items);
    const heading = detectHeading(text);
    pages.push({
      number,
      heading,
      paragraphs: text
        ? linesToParagraphs(text, heading)
        : ["此页未提取到可选择的文本，可能为扫描图片。"],
    });
  }

  return {
    id: `pdf-version-${Date.now()}`,
    label: `v${new Date()
      .toISOString()
      .slice(2, 10)
      .replaceAll("-", "")} · 本地 PDF`,
    fileName: file.name,
    sizeLabel: `${(file.size / 1024 / 1024).toFixed(1)} MB`,
    importedAt: new Date().toISOString().slice(0, 10),
    pageCount: pages.length,
    pages,
    sections: detectSections(pages),
  };
};
