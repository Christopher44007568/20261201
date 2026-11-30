import type {
  Issue,
  NumberedTarget,
  Reference,
  ReferenceChange,
  ReferenceView,
  RefLocation,
  RenumberChange,
  RenumberPreview,
  StandardDocument,
  Target,
  TargetKind,
  ValidationReport,
} from "./types";

export const KIND_META: Record<
  TargetKind,
  { name: string; prefix: string; icon: string }
> = {
  section: { name: "章节", prefix: "sec", icon: "section" },
  table: { name: "表格", prefix: "tbl", icon: "table" },
  figure: { name: "图", prefix: "fig", icon: "figure" },
  footnote: { name: "脚注", prefix: "fn", icon: "footnote" },
};

export function targetLabel(target: NumberedTarget): string {
  if (target.kind === "section") return `第 ${target.number} 章`;
  if (target.kind === "table") return `表 ${target.number}`;
  if (target.kind === "figure") return `图 ${target.number}`;
  return `${target.number}`;
}

export function targetTitle(target: NumberedTarget): string {
  if (target.kind === "footnote") return `脚注 ${target.number} · ${target.title}`;
  if (target.kind === "section") return target.title;
  return `${targetLabel(target)} ${target.title}`;
}

function makeTarget(
  target: Target,
  number: number,
  anchorPrefix: string,
): NumberedTarget {
  return {
    ...target,
    number,
    label: "",
    shortLabel: "",
    anchor: `${anchorPrefix}-${number}`,
  };
}

export function numberTargets(
  doc: StandardDocument,
  sections = doc.sections,
): Map<string, NumberedTarget> {
  const map = new Map<string, NumberedTarget>();
  const sectionIndex = new Map(
    sections.map((section, index) => [section.id, index]),
  );

  sections.forEach((section, index) => {
    const target = makeTarget(
      { id: section.id, kind: "section", title: section.title },
      index + 1,
      "sec",
    );
    target.label = `第 ${target.number} 章`;
    target.shortLabel = String(target.number);
    map.set(section.id, target);
  });

  const kinds: TargetKind[] = ["table", "figure", "footnote"];
  for (const kind of kinds) {
    const owned = doc.targets
      .map((target, targetIndex) => ({ target, targetIndex }))
      .filter((item) => item.target.kind === kind)
      .sort((a, b) => {
        const sectionA = sectionIndex.get(a.target.sectionId ?? "") ?? 9999;
        const sectionB = sectionIndex.get(b.target.sectionId ?? "") ?? 9999;
        return sectionA - sectionB || a.targetIndex - b.targetIndex;
      });
    owned.forEach(({ target }, index) => {
      const numbered = makeTarget(target, index + 1, KIND_META[kind].prefix);
      numbered.label = targetLabel(numbered);
      numbered.shortLabel =
        kind === "footnote" ? String(numbered.number) : numbered.label;
      map.set(target.id, numbered);
    });
  }
  return map;
}

export function findLocation(
  doc: StandardDocument,
  reference: Reference,
): RefLocation {
  const sectionIndex = doc.sections.findIndex(
    (section) => section.id === reference.sourceSectionId,
  );
  const section = doc.sections[sectionIndex];
  const paragraphIndex =
    section?.paragraphs.findIndex(
      (paragraph) => paragraph.id === reference.paragraphId,
    ) ?? -1;
  const paragraph = section?.paragraphs[paragraphIndex];
  const refIndex =
    paragraph?.parts
      .filter((part) => part.type === "ref")
      .findIndex(
        (part) => part.type === "ref" && part.refId === reference.id,
      ) ?? 0;
  return {
    sectionId: reference.sourceSectionId,
    sectionTitle: section?.title ?? "未知位置",
    paragraphId: reference.paragraphId,
    paragraphIndex: Math.max(paragraphIndex, 0),
    refIndex: Math.max(refIndex, 0),
  };
}

export function locationText(location: RefLocation): string {
  return `第 ${location.paragraphIndex + 1} 段 · 第 ${location.refIndex + 1} 处引用`;
}

export function referenceViews(doc: StandardDocument): ReferenceView[] {
  const numbered = numberTargets(doc);
  return doc.references.map((reference) => {
    const target = numbered.get(reference.targetId);
    const stale =
      !!target &&
      (reference.display !== target.label ||
        reference.anchor !== `#${target.anchor}`);
    return {
      ...reference,
      target,
      location: findLocation(doc, reference),
      status: !target ? "missing" : stale ? "stale" : "ok",
    };
  });
}

export function countReferencesByTarget(
  doc: StandardDocument,
): Map<string, number> {
  const counts = new Map<string, number>();
  doc.references.forEach((reference) => {
    counts.set(reference.targetId, (counts.get(reference.targetId) ?? 0) + 1);
  });
  return counts;
}

export function createRenumberPreview(
  doc: StandardDocument,
  newOrder: string[],
): RenumberPreview {
  const oldNumbered = numberTargets(doc);
  const byId = new Map(doc.sections.map((section) => [section.id, section]));
  const newSections = newOrder
    .map((id) => byId.get(id))
    .filter((section): section is NonNullable<typeof section> => !!section);
  const newNumbered = numberTargets(doc, newSections);
  const changes: RenumberChange[] = [];

  newNumbered.forEach((newTarget, targetId) => {
    const oldTarget = oldNumbered.get(targetId);
    if (!oldTarget || !newTarget) return;
    if (
      oldTarget.label !== newTarget.label ||
      oldTarget.anchor !== newTarget.anchor
    ) {
      changes.push({
        targetId,
        kind: newTarget.kind,
        title: newTarget.title,
        oldLabel: oldTarget.label,
        newLabel: newTarget.label,
        oldAnchor: `#${oldTarget.anchor}`,
        newAnchor: `#${newTarget.anchor}`,
        oldNumber: oldTarget.number,
        newNumber: newTarget.number,
      });
    }
  });

  const referenceChanges: ReferenceChange[] = [];
  doc.references.forEach((reference) => {
    const oldTarget = oldNumbered.get(reference.targetId);
    const newTarget = newNumbered.get(reference.targetId);
    if (!oldTarget || !newTarget) return;
    const displayChanged = reference.display !== newTarget.label;
    const anchorChanged = reference.anchor !== `#${newTarget.anchor}`;
    if (!displayChanged && !anchorChanged) return;
    referenceChanges.push({
      refId: reference.id,
      targetId: reference.targetId,
      title: newTarget.title,
      location: findLocation(doc, reference),
      oldDisplay: reference.display,
      newDisplay: newTarget.label,
      oldAnchor: reference.anchor,
      newAnchor: `#${newTarget.anchor}`,
      selected: true,
      targetChanged:
        oldTarget.label !== newTarget.label ||
        oldTarget.anchor !== newTarget.anchor,
    });
  });

  return {
    oldOrder: doc.sections.map((section) => section.id),
    newOrder,
    changes,
    referenceChanges,
  };
}

export function applyRenumberPreview(
  doc: StandardDocument,
  preview: RenumberPreview,
  selectedRefIds: Set<string>,
): StandardDocument {
  const byId = new Map(doc.sections.map((section) => [section.id, section]));
  const sections = preview.newOrder
    .map((id) => byId.get(id))
    .filter((section): section is NonNullable<typeof section> => !!section);
  const next: StandardDocument = {
    ...doc,
    sections,
    references: doc.references.map((reference) => {
      if (!selectedRefIds.has(reference.id)) return reference;
      const change = preview.referenceChanges.find(
        (item) => item.refId === reference.id,
      );
      if (!change) return reference;
      return {
        ...reference,
        display: change.newDisplay,
        anchor: change.newAnchor,
      };
    }),
  };
  next.lastSavedAt = new Date().toISOString();
  return next;
}

function cycleCanonical(path: string[]): string {
  const nodes = path.slice(0, -1);
  if (!nodes.length) return "";
  const rotations = nodes.map((_, index) =>
    [...nodes.slice(index), ...nodes.slice(0, index)].join(">"),
  );
  return rotations.sort()[0];
}

function detectCycles(doc: StandardDocument): Issue[] {
  const sectionIds = new Set(doc.sections.map((section) => section.id));
  const adjacency = new Map<string, Set<string>>();
  const edges = new Map<string, Reference[]>();
  const numbered = numberTargets(doc);

  doc.references.forEach((reference) => {
    const target = numbered.get(reference.targetId);
    if (!target || target.kind !== "section") return;
    if (!sectionIds.has(reference.sourceSectionId)) return;
    const next = adjacency.get(reference.sourceSectionId) ?? new Set<string>();
    next.add(reference.targetId);
    adjacency.set(reference.sourceSectionId, next);
    const key = `${reference.sourceSectionId}>${reference.targetId}`;
    const refs = edges.get(key) ?? [];
    refs.push(reference);
    edges.set(key, refs);
  });

  const state = new Map<string, 0 | 1 | 2>();
  const stack: string[] = [];
  const seen = new Set<string>();
  const issues: Issue[] = [];

  const visit = (sectionId: string) => {
    state.set(sectionId, 1);
    stack.push(sectionId);
    const neighbours = [...(adjacency.get(sectionId) ?? [])];
    for (const neighbour of neighbours) {
      const neighbourState = state.get(neighbour) ?? 0;
      if (neighbourState === 0) {
        visit(neighbour);
      } else if (neighbourState === 1) {
        const start = stack.lastIndexOf(neighbour);
        if (start < 0) continue;
        const path = [...stack.slice(start), neighbour];
        const key = cycleCanonical(path);
        if (seen.has(key)) continue;
        seen.add(key);
        const nodes = path.slice(0, -1);
        const sources = nodes.flatMap((source, index) => {
          const destination = path[index + 1];
          return (edges.get(`${source}>${destination}`) ?? []).map(
            (reference) => ({
              refId: reference.id,
              location: findLocation(doc, reference),
            }),
          );
        });
        const titles = nodes.map(
          (id) => numbered.get(id)?.title ?? id,
        );
        issues.push({
          id: `cycle-${key}`,
          severity: "error",
          code: "reference-cycle",
          title: `检测到循环引用 · ${titles.join(" → ")}`,
          detail: `循环链路：${titles.join(" → ")} → ${titles[0]}。请修改或删除其中至少一处章节引用。`,
          sources,
        });
      }
    }
    stack.pop();
    state.set(sectionId, 2);
  };

  doc.sections.forEach((section) => {
    if ((state.get(section.id) ?? 0) === 0) visit(section.id);
  });
  return issues;
}

export function validateDocument(doc: StandardDocument): ValidationReport {
  const views = referenceViews(doc);
  const issues: Issue[] = [];
  const missing = views.filter((view) => view.status === "missing");
  const stale = views.filter((view) => view.status === "stale");

  const missingByTarget = new Map<string, ReferenceView[]>();
  missing.forEach((reference) => {
    const list = missingByTarget.get(reference.targetId) ?? [];
    list.push(reference);
    missingByTarget.set(reference.targetId, list);
  });
  missingByTarget.forEach((references, targetId) => {
    issues.push({
      id: `missing-${targetId}`,
      severity: "error",
      code: "missing-target",
      title: `引用目标已删除 · ${references[0]?.display ?? targetId}`,
      detail: `有 ${references.length} 处正文引用仍指向已删除的 ${targetId}，发布前必须重新指定目标或删除引用。`,
      sources: references.map((reference) => ({
        refId: reference.id,
        location: reference.location,
      })),
    });
  });

  const staleByTarget = new Map<string, ReferenceView[]>();
  stale.forEach((reference) => {
    const list = staleByTarget.get(reference.targetId) ?? [];
    list.push(reference);
    staleByTarget.set(reference.targetId, list);
  });
  staleByTarget.forEach((references, targetId) => {
    const target = references[0]?.target;
    issues.push({
      id: `stale-${targetId}`,
      severity: "error",
      code: "stale-reference",
      title: `链接同步未完成 · ${target?.label ?? targetId}`,
      detail: `有 ${references.length} 处引用的显示文本或锚点与当前编号不一致。重新执行批量重编号并全选应用即可修复。`,
      sources: references.map((reference) => ({
        refId: reference.id,
        location: reference.location,
      })),
    });
  });

  issues.push(...detectCycles(doc));
  return {
    checkedAt: new Date().toISOString(),
    issues,
    referenceCount: views.length,
    targetCount: numberTargets(doc).size,
    syncedCount: views.filter((view) => view.status === "ok").length,
    canPublish:
      issues.length === 0 && doc.sections.length > 0 && views.length > 0,
  };
}

export function createReference(
  doc: StandardDocument,
  sourceSectionId: string,
  targetId: string,
): { doc: StandardDocument; refId: string } {
  const target = numberTargets(doc).get(targetId);
  if (!target) return { doc, refId: "" };
  const section = doc.sections.find((item) => item.id === sourceSectionId);
  if (!section) return { doc, refId: "" };
  const refId = `ref-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const paragraphId = `p-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const reference: Reference = {
    id: refId,
    sourceSectionId,
    paragraphId,
    targetId,
    display: target.label,
    anchor: `#${target.anchor}`,
  };
  return {
    refId,
    doc: {
      ...doc,
      sections: doc.sections.map((item) =>
        item.id !== sourceSectionId
          ? item
          : {
              ...item,
              paragraphs: [
                ...item.paragraphs,
                {
                  id: paragraphId,
                  parts: [
                    { type: "text", text: "补充说明另见 " },
                    { type: "ref", refId },
                    { type: "text", text: "。" },
                  ],
                },
              ],
            },
      ),
      references: [...doc.references, reference],
      lastSavedAt: new Date().toISOString(),
    },
  };
}

export function removeTarget(
  doc: StandardDocument,
  targetId: string,
): StandardDocument {
  return {
    ...doc,
    targets: doc.targets.filter((target) => target.id !== targetId),
    lastSavedAt: new Date().toISOString(),
  };
}

export function removeSection(
  doc: StandardDocument,
  sectionId: string,
): StandardDocument {
  const removedTargetIds = new Set(
    doc.targets
      .filter((target) => target.sectionId === sectionId)
      .map((target) => target.id),
  );
  const removedRefIds = new Set(
    doc.references
      .filter((reference) => reference.sourceSectionId === sectionId)
      .map((reference) => reference.id),
  );
  return {
    ...doc,
    sections: doc.sections.filter((section) => section.id !== sectionId),
    targets: doc.targets.filter(
      (target) =>
        target.sectionId !== sectionId && !removedTargetIds.has(target.id),
    ),
    references: doc.references
      .filter(
        (reference) =>
          reference.sourceSectionId !== sectionId &&
          !removedRefIds.has(reference.id),
      )
      .map((reference) =>
        removedTargetIds.has(reference.targetId)
          ? reference
          : reference,
      ),
    lastSavedAt: new Date().toISOString(),
  };
}

export function removeReference(
  doc: StandardDocument,
  refId: string,
): StandardDocument {
  let paragraphId = "";
  doc.sections.forEach((section) => {
    section.paragraphs.forEach((paragraph) => {
      if (paragraph.parts.some((part) => part.type === "ref" && part.refId === refId)) {
        paragraphId = paragraph.id;
      }
    });
  });
  return {
    ...doc,
    sections: doc.sections.map((section) => ({
      ...section,
      paragraphs: section.paragraphs
        .map((paragraph) =>
          paragraph.id !== paragraphId
            ? paragraph
            : {
                ...paragraph,
                parts: paragraph.parts.filter(
                  (part) => part.type !== "ref" || part.refId !== refId,
                ),
              },
        )
        .filter(
          (paragraph) =>
            paragraph.parts.length > 0 ||
            doc.references.some(
              (reference) =>
                reference.paragraphId === paragraph.id &&
                reference.id !== refId,
            ),
        ),
    })),
    references: doc.references.filter((reference) => reference.id !== refId),
    lastSavedAt: new Date().toISOString(),
  };
}
