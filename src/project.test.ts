import { describe, expect, it } from "vitest";
import { alignSources } from "./align";
import { demoAsr, demoFinal, demoSepakers } from "./demo";
import {
  buildProject,
  paragraphProofread,
  rebindSpeaker,
  restoreRevision,
  splitParagraph,
  validateParagraphs
} from "./project";
import type { Project, SourceBundle } from "./types";

function makeProject(): Project {
  const sources: SourceBundle = {
    asrFile: "asr.txt",
    finalFile: "final.txt",
    speakerFile: "speakers.csv",
    asr: structuredClone(demoAsr),
    final: structuredClone(demoFinal),
    importedAt: "2026-11-30T00:00:00.000Z"
  };
  return buildProject("测试口述史", sources, structuredClone(demoSepakers));
}

describe("段落拆分", () => {
  it("只移动唯一句子，不在相邻段落重复收录同一句话", () => {
    const project = makeProject();
    const target = project.paragraphs.find((paragraph) => paragraph.sentences.length > 1);
    expect(target).toBeDefined();
    if (!target) return;

    const originalText = target.sentences.map((sentence) => sentence.text).join("");
    const originalIds = target.sentences.map((sentence) => sentence.id);
    const beforeCount = project.paragraphs.length;

    const created = splitParagraph(project, target.id, 1);
    expect(created).not.toBeNull();
    expect(project.paragraphs).toHaveLength(beforeCount + 1);
    expect(validateParagraphs(project.paragraphs)).toBeUndefined();

    const targetIndex = project.paragraphs.findIndex((paragraph) => paragraph.id === target.id);
    const first = project.paragraphs[targetIndex];
    const second = project.paragraphs[targetIndex + 1];
    const firstIds = new Set(first.sentences.map((sentence) => sentence.id));
    const secondIds = new Set(second.sentences.map((sentence) => sentence.id));
    const overlap = [...firstIds].filter((id) => secondIds.has(id));
    const duplicateText = first.sentences.filter((sentence) =>
      second.sentences.some((next) => next.text.trim() === sentence.text.trim())
    );

    expect(overlap).toHaveLength(0);
    expect(duplicateText).toHaveLength(0);
    expect([...firstIds, ...secondIds]).toEqual(originalIds);
    expect(first.sentences.map((sentence) => sentence.text).join("") + second.sentences.map((sentence) => sentence.text).join("")).toBe(originalText);
    expect(project.revisions[0]?.kind).toBe("split");
  });
});

describe("说话人重绑", () => {
  it("完整保留原有逐句校对状态", () => {
    const project = makeProject();
    const target = project.paragraphs.find((paragraph) => paragraph.sentences.length > 1);
    const newSpeaker = project.speakers.find((speaker) => speaker.id !== target?.speakerId);
    expect(target).toBeDefined();
    expect(newSpeaker).toBeDefined();
    if (!target || !newSpeaker) return;

    target.sentences[0].proofread = true;
    target.sentences[1].proofread = false;
    const proofreadBefore = target.sentences.map((sentence) => sentence.proofread);
    const textBefore = target.sentences.map((sentence) => sentence.text);

    expect(rebindSpeaker(project, target.id, newSpeaker.id)).toBe(true);
    expect(target.speakerId).toBe(newSpeaker.id);
    expect(target.sentences.map((sentence) => sentence.proofread)).toEqual(proofreadBefore);
    expect(target.sentences.map((sentence) => sentence.text)).toEqual(textBefore);

    target.sentences.forEach((sentence) => {
      sentence.proofread = true;
    });
    expect(paragraphProofread(target)).toBe(true);
    const secondSpeaker = project.speakers.find((speaker) => speaker.id !== newSpeaker.id);
    if (secondSpeaker) {
      rebindSpeaker(project, target.id, secondSpeaker.id);
      expect(paragraphProofread(target)).toBe(true);
    }

    expect(project.revisions[0]?.kind).toBe("rebind");
    expect(project.revisions.some((revision) => revision.detail.includes("校对状态保持不变"))).toBe(
      true
    );
  });
});

describe("来源合并", () => {
  it("将未匹配的自动转录保留为待确认段落", () => {
    const speakers = structuredClone(demoSepakers);
    const result = alignSources(
      [
        { id: "asr_1", time: "00:01", speakerName: "林秀英", text: "这是校订稿里已有的句子。" },
        { id: "asr_2", time: "00:09", speakerName: "陈国安", text: "这句只存在于自动转录里。" }
      ],
      [{ id: "final_1", speakerName: "林秀英", text: "这是校订稿里已有的句子。" }],
      speakers
    );

    expect(result.paragraphs).toHaveLength(2);
    expect(result.unmatchedSegments).toBe(1);
    expect(result.paragraphs[1].issue).toContain("仅出现在自动转录中");
    expect(result.paragraphs[1].sentences[0].text).toBe("这句只存在于自动转录里。");
    expect(result.paragraphs[1].sentences[0].proofread).toBe(false);
  });
});

describe("历史快照", () => {
  it("恢复拆分前状态并继续保留恢复记录", () => {
    const project = makeProject();
    const originalCount = project.paragraphs.length;
    const target = project.paragraphs.find((paragraph) => paragraph.sentences.length > 1);
    expect(target).toBeDefined();
    if (!target) return;

    splitParagraph(project, target.id, 1);
    const splitRevision = project.revisions[0];
    expect(project.paragraphs).toHaveLength(originalCount + 1);

    expect(restoreRevision(project, splitRevision.id)).toBe(true);
    expect(project.paragraphs).toHaveLength(originalCount);
    expect(project.revisions[0].kind).toBe("restore");
    expect(project.revisions[0].before).toBe(`${originalCount + 1} 段`);
  });
});
