import { describe, expect, it } from "vitest";
import { createInitialDocument } from "./data";
import {
  applyRenumberPreview,
  createReference,
  createRenumberPreview,
  numberTargets,
  referenceViews,
  removeTarget,
  validateDocument,
} from "./engine";

describe("cross-reference engine", () => {
  it("accepts the seeded standard when all references are synchronized", () => {
    const report = validateDocument(createInitialDocument());
    expect(report.canPublish).toBe(true);
    expect(report.issues).toHaveLength(0);
    expect(report.syncedCount).toBe(report.referenceCount);
  });

  it("updates link text, href and internal IDs during a full renumber", () => {
    const doc = createInitialDocument();
    const order = doc.sections.map((section) => section.id);
    const architectureIndex = order.indexOf("sec-architecture");
    [order[architectureIndex - 1], order[architectureIndex]] = [
      order[architectureIndex],
      order[architectureIndex - 1],
    ];

    const preview = createRenumberPreview(doc, order);
    expect(
      preview.referenceChanges.some(
        (change) => change.refId === "ref-interface-arch",
      ),
    ).toBe(true);
    const selected = new Set(
      preview.referenceChanges.map((change) => change.refId),
    );
    const next = applyRenumberPreview(doc, preview, selected);
    const target = numberTargets(next).get("sec-architecture");
    const reference = next.references.find(
      (item) => item.id === "ref-interface-arch",
    );

    expect(target?.anchor).toBe("sec-3");
    expect(target?.label).toBe("第 3 章");
    expect(reference?.display).toBe("第 3 章");
    expect(reference?.anchor).toBe("#sec-3");
    expect(referenceViews(next).every((view) => view.status === "ok")).toBe(
      true,
    );
  });

  it("blocks publishing when a selected renumber leaves stale links", () => {
    const doc = createInitialDocument();
    const order = doc.sections.map((section) => section.id);
    const architectureIndex = order.indexOf("sec-architecture");
    [order[architectureIndex - 1], order[architectureIndex]] = [
      order[architectureIndex],
      order[architectureIndex - 1],
    ];
    const preview = createRenumberPreview(doc, order);
    const next = applyRenumberPreview(
      doc,
      preview,
      new Set(["ref-interface-arch"]),
    );
    const report = validateDocument(next);
    const stale = report.issues.find(
      (issue) => issue.code === "stale-reference",
    );

    expect(report.canPublish).toBe(false);
    expect(stale?.sources[0]?.location.sectionTitle).toBe("术语和定义");
    expect(stale?.sources[0]?.location.paragraphId).toBe("p-terms-2");
  });

  it("includes table and figure ID changes in the renumber preview", () => {
    const doc = createInitialDocument();
    const order = doc.sections.map((section) => section.id);
    const securityIndex = order.indexOf("sec-security");
    const architectureIndex = order.indexOf("sec-architecture");
    order.splice(securityIndex, 1);
    order.splice(architectureIndex, 0, "sec-security");

    const preview = createRenumberPreview(doc, order);
    const tableChange = preview.changes.find(
      (change) => change.targetId === "tbl-fields",
    );
    const selected = new Set(
      preview.referenceChanges.map((change) => change.refId),
    );
    const next = applyRenumberPreview(doc, preview, selected);
    const table = numberTargets(next).get("tbl-fields");
    const reference = next.references.find(
      (item) => item.id === "ref-interface-fields",
    );

    expect(tableChange).toMatchObject({
      kind: "table",
      oldLabel: "表 1",
      newLabel: "表 2",
      oldAnchor: "#tbl-1",
      newAnchor: "#tbl-2",
    });
    expect(table?.anchor).toBe("tbl-2");
    expect(reference?.display).toBe("表 2");
    expect(reference?.anchor).toBe("#tbl-2");
  });

  it("lists source locations when a reference target is deleted", () => {
    const next = removeTarget(createInitialDocument(), "tbl-fields");
    const report = validateDocument(next);
    const missing = report.issues.find(
      (issue) => issue.code === "missing-target",
    );

    expect(report.canPublish).toBe(false);
    expect(missing?.sources).toHaveLength(3);
    expect(
      missing?.sources.map((source) => source.location.paragraphId),
    ).toEqual(["p-scope-1", "p-interface-1", "p-appendix-1"]);
  });

  it("detects a chapter reference cycle and reports every edge source", () => {
    const result = createReference(
      createInitialDocument(),
      "sec-architecture",
      "sec-interface",
    );
    const report = validateDocument(result.doc);
    const cycle = report.issues.find(
      (issue) => issue.code === "reference-cycle",
    );

    expect(result.refId).not.toBe("");
    expect(report.canPublish).toBe(false);
    expect(cycle).toBeDefined();
    expect(cycle?.sources).toHaveLength(2);
    expect(
      cycle?.sources.map((source) => source.location.sectionId).sort(),
    ).toEqual(["sec-architecture", "sec-interface"]);
  });
});
