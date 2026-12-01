import type { Annotation, Excerpt, Tag, Workspace } from "./types";

const now = Date.now();

const tags: Tag[] = [
  { id: "river", name: "河流与城市", parentId: null, color: "#3d6b5d", createdAt: now },
  { id: "shipping", name: "航运记忆", parentId: "river", color: "#3d6b5d", createdAt: now },
  { id: "wharf", name: "码头生活", parentId: "river", color: "#3d6b5d", createdAt: now },
  { id: "people", name: "人物与口述", parentId: null, color: "#ad6044", createdAt: now },
  { id: "boatmen", name: "船工", parentId: "people", color: "#ad6044", createdAt: now },
  { id: "migration", name: "家庭迁徙", parentId: "people", color: "#ad6044", createdAt: now },
  { id: "systems", name: "制度与环境", parentId: null, color: "#817542", createdAt: now },
  { id: "water", name: "水利工程", parentId: "systems", color: "#817542", createdAt: now },
  { id: "ecology", name: "生态变化", parentId: "systems", color: "#817542", createdAt: now },
  { id: "field", name: "待核实线索", parentId: null, color: "#6f6a61", createdAt: now }
];

const annotations: Annotation[] = [
  {
    id: "a03",
    label: "批注 03",
    note: "汽笛时间可与地方志第 176 页互证。",
    createdAt: now
  },
  {
    id: "a07",
    label: "批注 07",
    note: "口述者记忆中的年份可能有一年偏差，待查档案。",
    createdAt: now
  },
  {
    id: "a12",
    label: "批注 12",
    note: "这里出现了同一事件的两个版本，保留原话以便交叉比较。",
    createdAt: now
  },
  {
    id: "a18",
    label: "批注 18",
    note: "与第四章的迁建记录形成时间线冲突。",
    createdAt: now
  },
  {
    id: "a21",
    label: "批注 21",
    note: "生态数据来自水文站内部油印材料，需补充出处。",
    createdAt: now
  }
];

const pages = [
  {
    number: 12,
    chapter: "第三章 · 江岸的钟声",
    paragraphs: [
      "清晨五点，汉口码头的第一声汽笛穿过雾气。搬运工把麻袋从跳板扛上驳船，江面像一块被反复折叠的铁皮。",
      "老船工周德顺记得，一九五四年水位最高时，码头只剩下系缆桩露在水面。人们用竹篙探路，把粮食一袋袋送到堤上。",
      "到了八十年代，集装箱卡车取代了肩挑背扛。码头的声音从号子变成发动机，但清晨的汽笛仍然准时。",
      "江边的茶馆里，几位退休工人每周聚会。他们不谈宏大的历史，只反复纠正彼此记错的船名和日期。"
    ]
  },
  {
    number: 13,
    chapter: "第三章 · 江岸的钟声",
    paragraphs: [
      "周德顺的父亲在民生公司做过十年水手。父子俩很少谈论这份工作，只有翻到旧照片时，才会说起哪一段江面最难走。",
      "一九六二年，周家从码头边的棚屋搬到堤内的砖房。搬家那天下着小雨，家具装了两条板船，一只木箱在江心翻了。",
      "周德顺说，船工的家庭总是随着水位迁徙。枯水时靠近河滩，涨水时退回坡上，房子像一条可以拖动的船。",
      "这些细碎经历没有被写进航运史，却解释了为什么老码头居民对洪水季有近乎本能的警觉。"
    ]
  },
  {
    number: 14,
    chapter: "第四章 · 堤岸之内",
    paragraphs: [
      "一九七〇年冬，沿江大堤开始加固。来自周边县城的民工住在临时工棚里，每天清晨按连队集合，晚上在煤油灯下记工分。",
      "工程改变了人与江的关系。过去洪水被视作季节性的邻居，加固之后，它逐渐成为需要被彻底挡在外面的风险。",
      "档案记载，这一段堤防累计完成土方四十七万立方米。数字精确而冷静，施工现场留下的照片却布满了泥浆和笑脸。",
      "负责测绘的技术员回忆，最难的不是计算坡度，而是说服沿岸住户暂时迁走。房屋可以丈量，记忆不能。"
    ]
  },
  {
    number: 15,
    chapter: "第四章 · 堤岸之内",
    paragraphs: [
      "堤防建成后，滩地被陆续开垦为菜地。春天种苋菜，秋天种萝卜，肥沃的淤泥让作物长得很快。",
      "老人们说，江滩的土每年都略有不同。上游冲下来的泥沙带着别处的气味，也带来一些从未见过的草籽。",
      "九十年代，采砂船增多，河床结构开始变化。枯水期露出的沙洲面积缩小，几种水鸟不再在此停留。",
      "水文站的记录显示，二〇〇三年以后，同流量下的水位与此前明显不同。河道正在以自己的方式回应人类工程。"
    ]
  },
  {
    number: 16,
    chapter: "第五章 · 声音的档案",
    paragraphs: [
      "码头的号子有固定的起句和应答。领号人根据货物重量改变节奏，后面的人只需跟着呼吸，不必记住词句。",
      "录音中，周德顺唱到一半忽然停下。他说，真正扛包的时候不会唱得这么完整，号子是给劳累的人一个共同的拍点。",
      "同一盘磁带里还录下了江轮靠岸的铃声。两种声音叠在一起，像是远去的劳动与仍然运行的交通短暂重逢。",
      "研究者把这段录音标注为“码头号子”，周德顺却觉得这个名字太整齐。他说，那只是大家干活时随口喊的。"
    ]
  },
  {
    number: 17,
    chapter: "第五章 · 声音的档案",
    paragraphs: [
      "二〇一〇年，老码头片区启动改造。仓库被改成咖啡馆，系缆桩保留下来，作为景观的一部分。",
      "搬迁办公室发放了纪念册，里面印着旧照片和地图。许多居民第一次看到自己生活过的街区被完整画在一张纸上。",
      "周德顺没有去新开的咖啡馆。他说那里太安静，听不见水拍岸的声音，也闻不到柴油和潮气。",
      "但每到周末，他仍会沿江走一段。走到旧码头的石阶前，他会停一会儿，再原路返回。"
    ]
  },
  {
    number: 18,
    chapter: "第六章 · 河流的尺度",
    paragraphs: [
      "测量一条河的寿命，需要不同的时间尺度。水位的涨落以小时计，河道的迁移以百年计，而一座城市的记忆介于两者之间。",
      "地方志把这段江岸描述为“舟楫辐辏，商贾云集”。但对生活在这里的人来说，河流首先是每天必须跨过或绕开的障碍。",
      "研究者尝试用 GIS 重建不同年代的岸线。旧地图、航拍照片和口述地点被放进同一坐标系，误差常常以数百米计。",
      "地图上的线越精确，未被记录的生活就越难被看见。技术提供了尺度，也制造了新的空白。"
    ]
  },
  {
    number: 19,
    chapter: "第六章 · 河流的尺度",
    paragraphs: [
      "在最后一次访谈中，周德顺带来一只生锈的搪瓷杯。杯底刻着他的工号，漆面已经剥落，但仍能看出航运公司的标志。",
      "他说，杯子是从父亲那里留下的。父亲从未讲过杯子的来历，只在每次上船前把它装进布袋。",
      "研究员为搪瓷杯拍了照片，登记为“生活用品”。周德顺看了很久，说这不对，它更像是一件护身的东西。",
      "访谈结束后，我们沿江走了很久。汽笛在远处响起，和四十年前并没有太大区别。"
    ]
  }
];

function makeExcerpt(
  id: string,
  tagIds: string[],
  pageIndex: number,
  paragraph: number,
  quote: string,
  annotationId: string | null = null
): Excerpt {
  const page = pages[pageIndex];
  const text = page.paragraphs[paragraph];
  const start = text.indexOf(quote);
  return {
    id,
    tagIds,
    page: page.number,
    paragraph,
    start,
    end: start + quote.length,
    quote,
    contextBefore: text.slice(Math.max(0, start - 18), start),
    contextAfter: text.slice(start + quote.length, start + quote.length + 18),
    sourcePage: page.number,
    annotationId,
    anchorStatus: start >= 0 ? "ok" : "invalid",
    createdAt: now - pageIndex * 1000,
    updatedAt: now - pageIndex * 1000
  };
}

const excerpts: Excerpt[] = [
  makeExcerpt("e00", ["shipping"], 0, 0, "第一声汽笛穿过雾气", "a03"),
  makeExcerpt("e01", ["shipping"], 0, 0, "清晨五点，汉口码头的第一声汽笛穿过雾气。", "a03"),
  makeExcerpt("e02", ["boatmen", "water"], 0, 1, "码头只剩下系缆桩露在水面", "a07"),
  makeExcerpt("e03", ["wharf"], 0, 1, "人们用竹篙探路，把粮食一袋袋送到堤上。"),
  makeExcerpt("e04", ["people"], 0, 3, "他们不谈宏大的历史，只反复纠正彼此记错的船名和日期。", "a12"),
  makeExcerpt("e05", ["migration"], 1, 1, "搬家那天下着小雨，家具装了两条板船，一只木箱在江心翻了。"),
  makeExcerpt("e06", ["boatmen", "migration"], 1, 2, "船工的家庭总是随着水位迁徙", "a07"),
  makeExcerpt("e07", ["water"], 2, 0, "每天清晨按连队集合，晚上在煤油灯下记工分。"),
  makeExcerpt("e08", ["water"], 2, 2, "这一段堤防累计完成土方四十七万立方米", "a18"),
  makeExcerpt("e09", ["ecology"], 3, 2, "枯水期露出的沙洲面积缩小，几种水鸟不再在此停留。", "a21"),
  makeExcerpt("e10", ["ecology", "water"], 3, 3, "同流量下的水位与此前明显不同", "a21"),
  makeExcerpt("e11", ["shipping", "wharf"], 4, 0, "领号人根据货物重量改变节奏", "a12"),
  makeExcerpt("e12", ["people"], 4, 1, "号子是给劳累的人一个共同的拍点。"),
  makeExcerpt("e13", ["wharf"], 5, 1, "许多居民第一次看到自己生活过的街区被完整画在一张纸上。"),
  makeExcerpt("e14", ["migration"], 5, 2, "他说那里太安静，听不见水拍岸的声音，也闻不到柴油和潮气。"),
  makeExcerpt("e15", ["people"], 6, 3, "地图上的线越精确，未被记录的生活就越难被看见。", "a18"),
  makeExcerpt("e16", ["field"], 7, 0, "杯底刻着他的工号，漆面已经剥落，但仍能看出航运公司的标志。"),
  makeExcerpt("e17", ["field"], 7, 2, "周德顺看了很久，说这不对，它更像是一件护身的东西。", "a12"),
  makeExcerpt("e18", ["river"], 7, 3, "汽笛在远处响起，和四十年前并没有太大区别。", "a03")
];

export const sampleWorkspace: Workspace = {
  version: 1,
  document: {
    id: "yangtze",
    title: "江岸的尺度",
    subtitle: "长江中游一座码头的口述生活史",
    author: "沈砚秋",
    edition: "田野笔记 · 2026 年校订版",
    pages
  },
  tags,
  annotations,
  excerpts
};
