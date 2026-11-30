import type {
  AsrSegment,
  FinalParagraph,
  Paragraph,
  Speaker
} from "./types";
import { normalizeText, sentenceParts, similarity, uid } from "./utils";

const colorPalette = ["#B45F3C", "#3F7168", "#5F6F8F", "#8A7A5C", "#8D5B7A", "#4F7B56"];

function cleanLine(line: string): string {
  return line.replace(/^\uFEFF/, "").trim();
}

function splitSpeakerLine(line: string, fallbackName: string): { speakerName: string; text: string } {
  const match = cleanLine(line).match(/^([^：:]{1,18})[：:]\s*(.+)$/);
  if (!match) return { speakerName: fallbackName, text: cleanLine(line) };
  return { speakerName: match[1].trim(), text: match[2].trim() };
}

export function parseAsrTranscript(text: string): AsrSegment[] {
  const segments: AsrSegment[] = [];
  cleanLine(text)
    .split(/\r?\n/)
    .map(cleanLine)
    .filter((line) => line && !/^[-=]{3,}$/.test(line))
    .forEach((line, index) => {
      const timeMatch = line.match(/^\[?((?:\d{1,2}:)?\d{1,2}:\d{2})\]?\s*/);
      const withoutTime = timeMatch ? line.slice(timeMatch[0].length) : line;
      const parsed = splitSpeakerLine(withoutTime, "未标注");
      if (!parsed.text) return;
      segments.push({
        id: `asr_${index + 1}`,
        time: timeMatch?.[1] ?? "",
        speakerName: parsed.speakerName,
        text: parsed.text
      });
    });
  return segments;
}

export function parseFinalTranscript(text: string): FinalParagraph[] {
  const paragraphs: FinalParagraph[] = [];
  cleanLine(text)
    .split(/\r?\n/)
    .map(cleanLine)
    .filter((line) => line && !/^[-=]{3,}$/.test(line))
    .forEach((line, index) => {
      const parsed = splitSpeakerLine(line, "未标注");
      if (!parsed.text) return;
      paragraphs.push({
        id: `final_${index + 1}`,
        speakerName: parsed.speakerName,
        text: parsed.text
      });
    });
  return paragraphs;
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"') {
      if (quoted && line[index + 1] === '"') {
        current += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (char === delimiter && !quoted) {
      cells.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  cells.push(current.trim());
  return cells;
}

export function parseSpeakerTable(text: string): Speaker[] {
  const lines = cleanLine(text)
    .split(/\r?\n/)
    .map(cleanLine)
    .filter(Boolean);
  if (!lines.length) return [];
  const delimiter = lines[0].includes("\t") ? "\t" : ",";
  const headers = splitCsvLine(lines[0], delimiter).map((item) => item.toLowerCase());
  const find = (names: string[], fallback: number): number => {
    const found = headers.findIndex((header) => names.some((name) => header.includes(name)));
    return found >= 0 ? found : fallback;
  };
  const nameIndex = find(["姓名", "name", "发言人"], 0);
  const roleIndex = find(["角色", "role", "身份"], 1);
  const aliasIndex = find(["别名", "alias", "备注", "note"], 2);
  const colorIndex = find(["颜色", "color"], 3);
  return lines.slice(1).map((line, index) => {
    const cells = splitCsvLine(line, delimiter);
    const name = cells[nameIndex] || `说话人 ${index + 1}`;
    const role = cells[roleIndex] || "待确认";
    const alias = cells[aliasIndex] || "";
    const color = cells[colorIndex] || colorPalette[index % colorPalette.length];
    return {
      id: `speaker_${index + 1}`,
      name,
      role,
      initials: name.slice(0, 2),
      color: /^#[0-9a-f]{6}$/i.test(color) ? color : colorPalette[index % colorPalette.length],
      note: alias
    };
  });
}

function resolveSpeaker(
  name: string,
  speakers: Speaker[],
  fallbackName?: string
): Speaker | undefined {
  const candidate = speakers.find((speaker) => {
    const aliases = speaker.note.split(/[|、,，]/).map((item) => item.trim());
    return speaker.name === name || aliases.includes(name);
  });
  if (candidate) return candidate;
  if (!fallbackName) return undefined;
  return speakers.find((speaker) => speaker.name === fallbackName);
}

export interface AlignResult {
  paragraphs: Paragraph[];
  matchedSentences: number;
  unmatchedSegments: number;
  conflicts: number;
}

export function alignSources(
  asr: AsrSegment[],
  finalParagraphs: FinalParagraph[],
  speakers: Speaker[]
): AlignResult {
  let matchedSentences = 0;
  let conflicts = 0;
  const usedSegments = new Set<string>();

  const paragraphs: Paragraph[] = finalParagraphs.map((source, paragraphIndex) => {
    const sentences = sentenceParts(source.text).map((text, sentenceIndex) => {
      const matches = asr
        .map((segment) => ({ segment, score: similarity(text, segment.text) }))
        .sort((left, right) => right.score - left.score);
      const best = matches[0];
      const strong = best && best.score >= 0.45 ? best.segment : undefined;
      if (strong) usedSegments.add(strong.id);
      if (best && best.score >= 0.45) matchedSentences += 1;
      const finalSpeaker = resolveSpeaker(source.speakerName, speakers);
      if (strong && finalSpeaker) {
        const autoSpeaker = resolveSpeaker(strong.speakerName, speakers);
        if (autoSpeaker && autoSpeaker.id !== finalSpeaker.id) conflicts += 1;
      }
      return {
        id: `sentence_${paragraphIndex + 1}_${sentenceIndex + 1}`,
        text,
        sourceText: strong?.text ?? "",
        sourceSegmentIds: strong ? [strong.id] : [],
        proofread: true
      };
    });

    const sourceIds = [...new Set(sentences.flatMap((sentence) => sentence.sourceSegmentIds))];
    const matched = sourceIds
      .map((id) => asr.find((segment) => segment.id === id))
      .filter((segment): segment is AsrSegment => Boolean(segment));
    const speaker =
      resolveSpeaker(source.speakerName, speakers) ??
      resolveSpeaker(matched[0]?.speakerName ?? "", speakers) ??
      speakers[0];
    const confidence =
      sentences.length > 0
        ? sentences.reduce((total, sentence) => {
            const segment = asr.find((item) => item.id === sentence.sourceSegmentIds[0]);
            return total + (segment ? similarity(sentence.text, segment.text) : 0.32);
          }, 0) / sentences.length
        : 0.3;

    return {
      id: `para_${paragraphIndex + 1}`,
      speakerId: speaker?.id ?? "unassigned",
      sentences,
      startTime: matched[0]?.time ?? "",
      sourceParagraphIds: [source.id],
      confidence,
      issue:
        matched.length === 0
          ? "未找到对应的自动转录片段"
          : confidence < 0.55
            ? "自动转录与校订文本差异较大"
            : null
    };
  });

  const unmatchedSegments = asr.filter((segment) => !usedSegments.has(segment.id));
  unmatchedSegments.forEach((segment, index) => {
    const speaker = resolveSpeaker(segment.speakerName, speakers) ?? speakers[0];
    paragraphs.push({
      id: `para_auto_${index + 1}`,
      speakerId: speaker?.id ?? "unassigned",
      sentences: [
        {
          id: `sentence_auto_${index + 1}_1`,
          text: segment.text,
          sourceText: segment.text,
          sourceSegmentIds: [segment.id],
          proofread: false
        }
      ],
      startTime: segment.time,
      sourceParagraphIds: [],
      confidence: 0,
      issue: "此句仅出现在自动转录中，需人工确认后并入校订稿"
    });
  });
  return { paragraphs, matchedSentences, unmatchedSegments: unmatchedSegments.length, conflicts };
}

export function findDuplicateSentenceIds(paragraphs: Paragraph[]): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  paragraphs.forEach((paragraph) => {
    paragraph.sentences.forEach((sentence) => {
      const key = `${sentence.id}::${normalizeText(sentence.text)}`;
      if (seen.has(key)) duplicates.add(sentence.id);
      seen.add(key);
    });
  });
  return [...duplicates];
}

export function sourcePreview(text: string, max = 92): string {
  const compact = text.replace(/\s+/g, " ").trim();
  return compact.length > max ? `${compact.slice(0, max)}…` : compact;
}

export function newSourceId(prefix: string): string {
  return uid(prefix);
}
