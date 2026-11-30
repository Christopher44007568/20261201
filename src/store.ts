import { createSeedState } from "./data";
import type {
  AppState,
  AttachmentPage,
  AttachmentVersion,
  CitationRecord,
  SourceLocator,
  SourceRecord,
} from "./types";

const STORAGE_KEY = "cite-trail.state.v1";

export const loadState = (): AppState => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createSeedState();
    const parsed = JSON.parse(raw) as AppState;
    if (!parsed.sources?.length || !parsed.citations?.length) {
      return createSeedState();
    }
    return parsed;
  } catch {
    return createSeedState();
  }
};

export const saveState = (state: AppState): void => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // The workspace remains usable if storage is unavailable.
  }
};

export const resetState = (): AppState => {
  localStorage.removeItem(STORAGE_KEY);
  return createSeedState();
};

export const currentVersion = (source: SourceRecord): AttachmentVersion =>
  source.versions.find((version) => version.id === source.activeVersionId) ??
  source.versions[source.versions.length - 1];

export const locatorText = (locator: SourceLocator): string => {
  if (locator.type === "page") return `第 ${locator.page ?? "—"} 页`;
  return locator.sectionLabel ?? "未命名章节";
};

export const describeLocator = (
  locator: SourceLocator,
  version: AttachmentVersion,
): string => {
  if (locator.type === "section") {
    const section = version.sections.find((item) => item.id === locator.sectionId);
    if (!section) return locator.sectionLabel ?? "章节标签已失效";
    return `${section.label} · 第 ${section.pageNumber} 页`;
  }
  return `第 ${locator.page} 页`;
};

export const citationForBody = (
  state: AppState,
  citationId: string,
): CitationRecord | undefined =>
  state.citations.find((citation) => citation.id === citationId);

export const sourceForCitation = (
  state: AppState,
  citation: CitationRecord,
): SourceRecord | undefined =>
  state.sources.find((source) => source.id === citation.sourceId);

export const citationsForSource = (
  state: AppState,
  sourceId: string,
): CitationRecord[] =>
  state.citations.filter((citation) => citation.sourceId === sourceId);

export const referenceNumberForSource = (
  state: AppState,
  sourceId: string,
): number =>
  Math.min(
    ...citationsForSource(state, sourceId).map(
      (citation) => citation.referenceNumber,
    ),
  );

export const isCitationResolvable = (
  state: AppState,
  citation: CitationRecord,
): boolean => {
  if (citation.status === "review") return false;
  const source = sourceForCitation(state, citation);
  if (!source || source.activeVersionId !== citation.versionId) return false;
  const version = currentVersion(source);
  if (citation.locator.type === "page") {
    return version.pages.some((page) => page.number === citation.locator.page);
  }
  return version.sections.some(
    (section) => section.id === citation.locator.sectionId,
  );
};

const timestamp = (): string =>
  new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date());

export const replaceSourceVersion = (
  state: AppState,
  sourceId: string,
  nextVersion: AttachmentVersion,
): AppState => {
  const at = timestamp();
  const sources = state.sources.map((source) => {
    if (source.id !== sourceId) return source;
    const versions = source.versions.some(
      (version) => version.id === nextVersion.id,
    )
      ? source.versions
      : [...source.versions, nextVersion];
    return {
      ...source,
      versions,
      activeVersionId: nextVersion.id,
    };
  });

  const citations = state.citations.map((citation) => {
    if (citation.sourceId !== sourceId) return citation;

    if (citation.locator.type === "section") {
      const matchingSection = nextVersion.sections.find(
        (section) =>
          section.id === citation.locator.sectionId ||
          section.label === citation.locator.sectionLabel,
      );
      if (matchingSection) {
        return {
          ...citation,
          versionId: nextVersion.id,
          locator: {
            ...citation.locator,
            sectionId: matchingSection.id,
            sectionLabel: matchingSection.label,
          },
          history: [
            ...citation.history,
            {
              at,
              text: `附件已更新为「${nextVersion.label}」，章节标签仍存在，定位保持有效。`,
            },
          ],
        };
      }
      return {
        ...citation,
        status: "review" as const,
        reviewReason: `新版本中未找到章节「${citation.locator.sectionLabel ?? "未命名章节"}」，原定位已暂停。`,
        history: [
          ...citation.history,
          {
            at,
            text: `附件已更新为「${nextVersion.label}」，原章节标签缺失，标记待复核。`,
          },
        ],
      };
    }

    return {
      ...citation,
      status: "review" as const,
      reviewReason: `附件已从旧版本更换为「${nextVersion.label}」。原页码 ${citation.locator.page} 可能对应不同内容，已暂停跳转。`,
      history: [
        ...citation.history,
        {
          at,
          text: `附件已更新为「${nextVersion.label}」，旧页码定位标记待复核。`,
        },
      ],
    };
  });

  return { ...state, sources, citations };
};

export const resolveCitation = (
  state: AppState,
  citationId: string,
  versionId: string,
  locator: SourceLocator,
): AppState => {
  const at = timestamp();
  return {
    ...state,
    citations: state.citations.map((citation) => {
      if (citation.id !== citationId) return citation;
      return {
        ...citation,
        versionId,
        locator,
        status: "verified",
        reviewReason: undefined,
        reviewedAt: at,
        history: [
          ...citation.history,
          {
            at,
            text: `复核完成，重新关联至${locatorText(locator)}${
              locator.type === "section" ? `「${locator.sectionLabel}」` : ""
            }。`,
          },
        ],
      };
    }),
  };
};

const makePage = (
  number: number,
  heading: string | undefined,
  text: string,
): AttachmentPage => ({
  number,
  heading,
  paragraphs: text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.replace(/\s*\n\s*/g, " ").trim())
    .filter(Boolean),
});

const detectHeading = (text: string): string | undefined => {
  const firstLine = text.trim().split("\n")[0]?.trim() ?? "";
  if (firstLine.length > 0 && firstLine.length <= 42 && !/[。！？；]/.test(firstLine)) {
    return firstLine;
  }
  return undefined;
};

const detectSections = (pages: AttachmentPage[]) =>
  pages.flatMap((item) => {
    const heading = item.heading ?? "";
    if (!/^(第[一二三四五六七八九十百0-9]+[章节]|[一二三四五六七八九十]+[、.．])/.test(heading)) {
      return [];
    }
    return [
      {
        id: `section-${item.number}-${heading.slice(0, 12)}`,
        label: heading,
        pageNumber: item.number,
      },
    ];
  });

export const versionFromText = (
  fileName: string,
  text: string,
  sizeBytes: number,
): AttachmentVersion => {
  const normalized = text.replace(/\r\n?/g, "\n").trim();
  const chunks = normalized.includes("\f")
    ? normalized.split("\f")
    : [normalized];
  let cursor = 1;
  const pages = chunks
    .filter((chunk) => chunk.trim())
    .map((chunk) => {
      const heading = detectHeading(chunk);
      const page = makePage(cursor, heading, chunk);
      cursor += 1;
      return page;
    });

  const safePages =
    pages.length > 0
      ? pages
      : [makePage(1, undefined, "附件暂无可读取的文本内容。")];

  return {
    id: `version-${Date.now()}`,
    label: `v${new Date()
      .toISOString()
      .slice(2, 10)
      .replaceAll("-", "")} · 本地导入`,
    fileName,
    sizeLabel: `${(sizeBytes / 1024 / 1024).toFixed(1)} MB`,
    importedAt: new Date().toISOString().slice(0, 10),
    pageCount: safePages.length,
    pages: safePages,
    sections: detectSections(safePages),
  };
};

export const downloadSnapshot = (state: AppState): void => {
  const blob = new Blob([JSON.stringify(state, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `引径快照_${new Date().toISOString().slice(0, 10)}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
};
