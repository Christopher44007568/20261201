import assert from "node:assert/strict";
import {
  activeEntries,
  auditDestinations,
  buildMovePlan,
  validateWorkspace,
} from "../src/engine";
import { parseMarkdown } from "../src/parser";
import { createSeedWorkspace } from "../src/seed";
import { createStore } from "../src/store";

function entryByRef(
  core: ReturnType<typeof createSeedWorkspace>,
  team: string,
  reference: string,
) {
  const snippet = core.snippets.find((item) => item.team === team);
  assert.ok(snippet, `missing snippet ${team}`);
  const entry = snippet.entries.find((item) => item.reference === reference);
  assert.ok(entry, `missing ${reference} in ${team}`);
  return entry;
}

const seed = createSeedWorkspace();
const seedIssues = validateWorkspace(seed);
const allSeedEntries = seed.snippets.flatMap((snippet) => snippet.entries);

assert.equal(allSeedEntries.length, 18, "seed should contain 18 entries");
assert.equal(seed.snippets.length, 3, "seed should contain three teams");
assert.equal(
  seed.snippets[0]?.entries[0]?.sourceVersion,
  "1.9.0",
  "version heading should parse",
);
assert.equal(
  seed.snippets[0]?.entries[0]?.dependsOn[0],
  "#479",
  "dependency annotation should parse",
);
assert.ok(
  seedIssues.some(
    (issue) =>
      issue.code === "CROSS_VERSION_REFERENCE" &&
      issue.message.includes("#482"),
  ),
  "cross-version reference must be detected",
);
assert.ok(
  seedIssues.some((issue) => issue.code === "DUPLICATE_TITLE"),
  "duplicate title must be detected",
);
assert.ok(
  seedIssues.every((issue) => issue.code !== "VERSION_ORDER"),
  "seed version order should be legal",
);
console.log("PASS parse + cross-version reference + duplicate title");

const mobile = seed.snippets.find((snippet) => snippet.team === "移动端");
assert.ok(mobile);
const ios = mobile.entries.find((entry) => entry.reference === "#485");
assert.ok(ios);
const movePlan = buildMovePlan(seed, ios.id, "v-180");
assert.ok(movePlan);
assert.deepEqual(
  new Set(movePlan.movedEntries.map((entry) => entry.reference)),
  new Set(["#485", "#482", "#479"]),
  "move closure must include transitive dependencies",
);
console.log("PASS transitive dependency closure");

const dependencyStore = createStore();
const dependencyCore = dependencyStore.getCore();
const exportTask = entryByRef(dependencyCore, "核心平台", "#479");
const exportedVersion = exportTask.versionId;
dependencyStore.moveEntry(exportTask.id, "v-180");
assert.ok(
  dependencyStore
    .getIssues()
    .some(
      (issue) =>
        issue.code === "DEPENDENCY_MOVED" &&
        issue.message.includes("#479"),
    ),
  "moving a dependency away must surface closure break",
);
assert.equal(
  dependencyStore.getIssues().filter((issue) => issue.severity === "blocker")
    .length > 0,
  true,
  "broken dependency must block apply",
);
assert.equal(
  dependencyStore.applyBatch().ok,
  false,
  "apply must fail while dependency closure is broken",
);
assert.notEqual(exportedVersion, "v-180");
console.log("PASS dependency move detection + apply gate");

const store = createStore();
const preBatch = structuredClone(store.getCore());
const originalVersions = preBatch.versions.map((version) => version.label);
const originalMarkdown = preBatch.snippets.map(
  (snippet) => snippet.originalMarkdown,
);
const originalAssignments = new Map(
  preBatch.snippets.flatMap((snippet) =>
    snippet.entries.map((entry) => [entry.id, entry.versionId] as const),
  ),
);
const publishBefore = store.publish();
assert.equal(
  publishBefore.ok,
  false,
  "cross-version reference must block publish",
);
assert.ok(publishBefore.blockers > 0);

const iosEntry = entryByRef(store.getCore(), "移动端", "#485");
const moveResult = store.moveEntry(iosEntry.id, "v-180");
assert.equal(moveResult.ok, true, "entry move should be recorded");
assert.equal(
  store.getState().dirtyChanges > 0,
  true,
  "move must create an open batch",
);
assert.equal(
  store.getIssues().some((issue) => issue.code === "DEPENDENCY_MOVED"),
  false,
  "moving with dependency closure should keep dependencies together",
);

const undo = store.undoBatch();
assert.equal(undo.ok, true);
assert.deepEqual(
  store.getState().versions.map((version) => version.label),
  originalVersions,
  "undo must restore version order",
);
assert.deepEqual(
  store.getState().snippets.map((snippet) => snippet.originalMarkdown),
  originalMarkdown,
  "undo must restore exact original fragments",
);
assert.deepEqual(
  new Map(
    store
      .getState()
      .snippets.flatMap((snippet) =>
        snippet.entries.map((entry) => [entry.id, entry.versionId] as const),
      ),
  ),
  originalAssignments,
  "undo must restore original destinations",
);
console.log("PASS publish gate + whole-batch exact restore");

const resolvedStore = createStore();
const winner = entryByRef(resolvedStore.getCore(), "核心平台", "#482");
resolvedStore.resolveReference(winner.id);
assert.equal(
  resolvedStore.getIssues().some((issue) => issue.severity === "blocker"),
  false,
  "resolving the reference conflict should clear blockers",
);
assert.equal(resolvedStore.applyBatch().ok, true, "clean batch should apply");
const audit = auditDestinations(resolvedStore.getCore());
assert.equal(audit.unique, true, "each original entry must have one destination");
assert.equal(
  audit.active + audit.excluded + audit.unassigned,
  audit.total,
  "destination audit must account for every original entry",
);
const published = resolvedStore.publish();
assert.equal(published.ok, true, "clean workspace should publish");
assert.equal(resolvedStore.getState().published, true);
console.log("PASS unique destination audit + clean publish");

const boundaryStore = createStore();
const boundaryWinner = entryByRef(boundaryStore.getCore(), "核心平台", "#482");
boundaryStore.resolveReference(boundaryWinner.id);
assert.equal(boundaryStore.applyBatch().ok, true);
const offlineNote = entryByRef(boundaryStore.getCore(), "移动端", "#488");
assert.equal(boundaryStore.moveEntry(offlineNote.id, "v-180").ok, true);
assert.equal(boundaryStore.applyBatch().ok, true);
const appliedAssignments = new Map(
  boundaryStore
    .getCore()
    .snippets.flatMap((snippet) =>
      snippet.entries.map((entry) => [entry.id, entry.versionId] as const),
    ),
);
const reminder = entryByRef(boundaryStore.getCore(), "增长", "#472");
boundaryStore.moveEntry(reminder.id, "v-172");
assert.equal(boundaryStore.undoBatch().ok, true);
assert.deepEqual(
  new Map(
    boundaryStore
      .getCore()
      .snippets.flatMap((snippet) =>
        snippet.entries.map((entry) => [entry.id, entry.versionId] as const),
      ),
  ),
  appliedAssignments,
  "a new batch after apply must not roll back the previously applied batch",
);
console.log("PASS applied batch boundary");

const orderStore = createStore();
const topVersion = orderStore.getState().versions[0];
assert.ok(topVersion);
orderStore.reorderVersion(topVersion.id, 1);
assert.ok(
  orderStore.getIssues().some((issue) => issue.code === "VERSION_ORDER"),
  "moving a newer version below an older one must be illegal",
);
assert.equal(
  orderStore.applyBatch().ok,
  false,
  "illegal version order must block apply",
);
console.log("PASS illegal version ordering gate");

const parserSample = parseMarkdown(
  `## [2.0.0] - 2027-01-01
### Added
### Added
- First item (#900) [depends: #899, #898]
- Second item (#901)`,
  "test-snippet",
);
assert.equal(parserSample.entries.length, 2);
assert.equal(parserSample.entries[0]?.reference, "#900");
assert.deepEqual(parserSample.entries[0]?.dependsOn, ["#899", "#898"]);
assert.ok(
  parserSample.notes.some((note) => note.code === "duplicate-heading"),
);
console.log("PASS duplicate heading parse + dependency list");

assert.equal(activeEntries(seed).length, 18);
console.log("\nAll merge-engine acceptance checks passed.");
