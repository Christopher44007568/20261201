import { test } from "node:test";
import assert from "node:assert/strict";
import type { DocVersion } from "../src/types.js";
import {
  ancestorIds,
  buildVersionMap,
  hasCycle,
  isAncestorOrSelf,
  relate,
} from "../src/model/ancestry.js";

function version(
  id: string,
  docId: string,
  parentId: string | null,
): DocVersion {
  return {
    id,
    docId,
    label: id,
    parentId,
    createdAt: "",
    contentHash: `hash-${id}`,
    attachmentIds: [],
    dependencies: [],
    note: "",
  };
}

const versions = [
  version("a1", "DOC-A", null),
  version("a2", "DOC-A", "a1"),
  version("a3", "DOC-A", "a2"),
  version("a2x", "DOC-A", "a1"),
  version("b1", "DOC-B", null),
];
const map = buildVersionMap(versions);

test("ancestorIds 沿 parentId 收集含自身的祖先链", () => {
  assert.deepEqual([...ancestorIds("a3", map)].sort(), ["a1", "a2", "a3"]);
});

test("isAncestorOrSelf 判定祖先与自身", () => {
  assert.equal(isAncestorOrSelf("a1", "a3", map), true);
  assert.equal(isAncestorOrSelf("a3", "a1", map), false);
  assert.equal(isAncestorOrSelf("a2", "a2", map), true);
});

test("relate 识别同文档分叉分支与跨文档无关版本", () => {
  assert.equal(relate(map.get("a2")!, map.get("a3")!, map), "ancestor");
  assert.equal(relate(map.get("a3")!, map.get("a2")!, map), "descendant");
  assert.equal(relate(map.get("a2")!, map.get("a2x")!, map), "divergent");
  assert.equal(relate(map.get("a1")!, map.get("b1")!, map), "unrelated");
});

test("hasCycle 对无环数据返回 false", () => {
  assert.equal(hasCycle(map), false);
});

test("hasCycle 能检测构造出的祖先环", () => {
  const cyclic = buildVersionMap([
    { ...version("x1", "DOC-X", null), parentId: "x2" },
    version("x2", "DOC-X", "x1"),
  ]);
  assert.equal(hasCycle(cyclic), true);
});
