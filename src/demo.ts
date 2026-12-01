import type { TextFile } from "./types";

function sample(
  id: string,
  path: string,
  content: string,
): TextFile {
  const name = path.split("/").at(-1) ?? path;
  return {
    id,
    name,
    path,
    content,
    size: new Blob([content]).size,
    source: "sample",
    appliedRules: [],
  };
}

export function createSampleFiles(): TextFile[] {
  return [
    sample(
      "sample-autumn",
      "content/journal/autumn.md",
      `# 十月的晨光

晨光落在旧城区的砖墙上，像一层很薄的琥珀。
我们沿着河岸走，讨论「晨光计划」下一季要记录的地方。

## 编辑手记

晨光不是被看见的，它是在等待里慢慢发生的。
`,
    ),
    sample(
      "sample-winter",
      "content/journal/winter.txt",
      `冬日来信 / 第一期

清晨六点，晨光从百叶窗的缝隙里进来。
这一期我们想聊聊慢下来的方法，以及晨光计划的第一位读者。
`,
    ),
    sample(
      "sample-config",
      "config/site.json",
      `{
  "siteName": "晨光手记",
  "description": "记录晨光、街道与普通人的故事。",
  "navigation": ["首页", "晨光计划", "归档"],
  "accent": "#d85a3b"
}
`,
    ),
  ];
}

export const DEFAULT_RULE = {
  mode: "literal" as const,
  find: "晨光",
  replace: "远山",
  caseSensitive: true,
  multiline: false,
  dotAll: false,
  contextEnabled: false,
  contextBefore: "",
  contextAfter: "",
};
