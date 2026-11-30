import { SECTION_SEEDS, type SectionSeed } from "./corpus";
import type { ParagraphPair, PolicyDocument, PolicySection } from "./types";

const ACTIONS = ["统筹推进", "规范开展", "持续完善", "依法加强", "有序推动", "优化提升"];
const PRINCIPLES = ["公平公正", "安全可控", "集约高效", "开放协同", "包容审慎", "权责一致"];
const SECONDARY = [
  "相关单位应当明确责任人员、办理时限和评价标准。",
  "重大事项应当依法开展风险评估并履行公开程序。",
  "涉及财政资金的，应当按照预算绩效管理规定执行。",
  "对发现的问题，应当建立清单并及时整改销号。",
  "有关工作进展应当定期向社会公开并接受监督。",
];

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(items: T[], random: () => number): T {
  return items[Math.floor(random() * items.length)];
}

function buildParagraph(section: SectionSeed, sectionIndex: number, index: number): string {
  const random = mulberry32(sectionIndex * 100_003 + index * 7919);
  const subject = pick(section.subjects, random);
  const object = pick(section.objects, random);
  const mechanism = pick(section.mechanisms, random);
  const outcome = pick(section.outcomes, random);
  const action = pick(ACTIONS, random);
  const principle = pick(PRINCIPLES, random);
  const closing = pick(SECONDARY, random);
  const variant = Math.floor(random() * 4);

  if (variant === 0) {
    return `在${section.theme}工作中，${subject}应当${action}${object}，同步建立${mechanism}，${outcome}。${closing}`;
  }
  if (variant === 1) {
    return `${subject}应当将${object}纳入${section.theme}年度重点任务，按照${principle}的要求健全${mechanism}，切实${outcome}。${closing}`;
  }
  if (variant === 2) {
    return `${subject}负责统筹${object}，支持有关单位依法${action}相关服务；对重大问题应当及时研究，通过${mechanism}推动解决，${outcome}。${closing}`;
  }
  return `${subject}在推进${object}时，应当坚持${principle}原则，完善${mechanism}，不得设置不合理条件，切实${outcome}。${closing}`;
}

function reviseParagraph(text: string, index: number): string {
  if (index === 1) {
    return `${text.replace("应当", "可以")}县级人民政府应当同步建立政策执行评估机制。`;
  }
  if (index === 5) {
    return `${text}对涉及跨部门协同的事项，由县数据主管部门牵头会商。`;
  }
  if (index === 10) {
    return text.replace("相关单位应当", "有关部门和单位应当") + "执行情况纳入年度督查范围。";
  }
  if (index === 17) {
    return `${text}鼓励行业协会商会参与政策实施效果评价。`;
  }
  if (index % 41 === 6) {
    return `${text}同时，建立专项评估和意见反馈机制，评估结果作为优化政策的重要依据。`;
  }
  if (index % 137 === 21) {
    return text.replace("应当", "可以") + "具体办法由县人民政府另行制定。";
  }
  return text;
}

function createSections(paragraphs: ParagraphPair[]): PolicySection[] {
  const sections: PolicySection[] = [];
  let cursor = 0;
  for (const seed of SECTION_SEEDS) {
    sections.push({
      id: seed.id,
      title: seed.title,
      shortTitle: seed.shortTitle,
      start: cursor,
      end: cursor + seed.count - 1,
    });
    cursor += seed.count;
  }
  return sections;
}

export function createSampleDocument(): PolicyDocument {
  const paragraphs: ParagraphPair[] = [];
  let globalIndex = 0;

  SECTION_SEEDS.forEach((section, sectionIndex) => {
    for (let localIndex = 0; localIndex < section.count; localIndex += 1) {
      const left = buildParagraph(section, sectionIndex, localIndex);
      const articleNo = Math.floor(globalIndex / 7) + 1;
      paragraphs.push({
        id: `p-${String(globalIndex + 1).padStart(4, "0")}`,
        sectionId: section.id,
        article: `第${articleNo}条`,
        left,
        right: reviseParagraph(left, globalIndex),
      });
      globalIndex += 1;
    }
  });

  return {
    id: "county-digital-economy-2026",
    title: "县域数字经济促进条例",
    subtitle: "修订草案对照稿",
    documentNo: "衡政规〔2026〕第 18 号",
    leftLabel: "现行版本",
    rightLabel: "修订草案",
    leftDate: "2023-09-01 施行",
    rightDate: "2026-11-28 征求意见稿",
    sections: createSections(paragraphs),
    paragraphs,
  };
}

export function getDocumentStats(document: PolicyDocument) {
  let leftChars = 0;
  let rightChars = 0;
  let changed = 0;

  for (const paragraph of document.paragraphs) {
    leftChars += paragraph.left.length;
    rightChars += paragraph.right.length;
    if (paragraph.left !== paragraph.right) changed += 1;
  }

  return {
    paragraphs: document.paragraphs.length,
    leftChars,
    rightChars,
    totalChars: leftChars + rightChars,
    changed,
  };
}
