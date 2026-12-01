import type { Book, Chapter, Note } from "./types.ts";

const text = (value: string) => ({ type: "text" as const, value });
const cite = (noteId: string, fallbackNumber?: string) => ({
  type: "cite" as const,
  noteId,
  fallbackNumber,
});

const chapters: Chapter[] = [
  {
    id: "chapter-1",
    indexLabel: "第一章",
    title: "河湾",
    kicker: "上游 · 一九七六",
    footnoteIds: ["fn-1", "fn-2", "fn-3", "fn-4", "fn-5"],
    paragraphs: [
      {
        id: "c1-p1",
        segments: [
          text("我第一次见到那条河，是在暮春将尽的时候。桐花已经落了满地，枝头还挂着最后几簇，白得像一场没有下完的雪。外祖父把船缆系在老柳树上，说水涨了，今日不渡。"),
          cite("fn-1"),
          text("我坐在石阶上，看浑黄的水一层层漫过浅滩，把去年留下的脚印全部抹平。"),
        ],
      },
      {
        id: "c1-p2",
        segments: [
          text("外祖父年轻时在渡口替人撑船。他说河上的日子没有钟点，天亮看水色，天黑听风声。有一年发了大水，上游漂下来整座屋架，梁上还停着一只不肯飞走的鸡。"),
          cite("fn-2"),
          text("后来那只鸡在船尾住了三天，第四天清晨，随着一片芦苇洲一起消失了。"),
        ],
      },
      {
        id: "c1-p3",
        segments: [
          text("我一直以为，河是一条会移动的路。它从山里来，带着石头的冷气，又在平原上慢下来，把泥沙一层层交给两岸。船走过的地方，水面很快合拢，像从未被切开过。"),
          cite("fn-3"),
        ],
      },
      {
        id: "c1-p4",
        segments: [
          text("傍晚雨停了。外祖父从灶间端出一碗姜汤，碗沿有一道旧缺口。他年轻时磕坏的，用了四十多年，仍不肯换。"),
          cite("fn-4"),
          cite("fn-5"),
          text("我捧着碗，听见河在屋后翻了一个身。"),
        ],
      },
    ],
  },
  {
    id: "chapter-2",
    indexLabel: "第二章",
    title: "纸上的声音",
    kicker: "中游 · 旧城",
    footnoteIds: ["fn-6", "fn-7", "fn-8", "fn-9"],
    paragraphs: [
      {
        id: "c2-p1",
        segments: [
          text("旧城的印刷厂藏在两条街的夹缝里。门脸很窄，走进去却有一排高窗，光从蒙尘的玻璃上落下来，把空气里的纸屑照成缓慢的金色。"),
          cite("fn-6"),
          text("排字工老周说，铅字有自己的声音，只是人得先安静下来才听得见。"),
        ],
      },
      {
        id: "c2-p2",
        segments: [
          text("他把一枚“河”字递给我。字面微微凸起，边缘被无数双手磨得发亮。我把它放回字盘，听见很轻的一声“嗒”，像一滴水落进深井。"),
          cite("fn-7"),
          text("那是那个下午我听见的第一个字。"),
        ],
      },
      {
        id: "c2-p3",
        segments: [
          text("印刷厂的墙上贴着值班表，最下面一行用红笔写着：夜间断电，请勿开机器。字迹被潮气晕开，像一小片晚霞。老周说，机器停了，纸上的声音反而更清楚。"),
          cite("fn-8"),
          cite("fn-9"),
          text("我不明白他的意思，只看见窗外的梧桐叶一片片翻过身来。"),
        ],
      },
      {
        id: "c2-p4",
        segments: [
          text("离开时，老周送我一叠裁坏的纸边。纸上什么都没有，却带着油墨和旧木头的味道。很多年后我才知道，有些声音并不需要被印出来。"),
          cite("en-1"),
        ],
      },
    ],
  },
  {
    id: "chapter-3",
    indexLabel: "第三章",
    title: "渡口来信",
    kicker: "下游 · 雨季",
    footnoteIds: ["fn-10", "fn-11"],
    paragraphs: [
      {
        id: "c3-p1",
        segments: [
          text("雨季来临前，我收到一封没有寄件人的信。信封上只写着渡口的旧名，邮戳已经模糊，像被水泡过。里面是一张对折的纸，和一片干透的梧桐叶。"),
          cite("fn-10"),
        ],
      },
      {
        id: "c3-p2",
        segments: [
          text("信里只有一句话：水落时，请替我看一眼石阶最下面的一级。我反复读这句话，直到纸面起毛。窗外开始下雨，雨脚从河面一直追到窗台。"),
          cite("fn-missing", "9"),
        ],
      },
      {
        id: "c3-p3",
        segments: [
          text("我回到河湾时，外祖父已经不再撑船。他坐在门口，膝头摊着一本旧账册，里面记着每一趟渡船的人数、货物和天气。最后一页停在七月，墨迹很深。"),
          text("那一页没有写完。空着的地方，正好够放一枚脚注。"),
        ],
      },
      {
        id: "c3-p4",
        segments: [
          text("傍晚，我独自走到渡口。石阶果然露了出来，最下面一级被水冲得只剩半边。缝隙里卡着一枚铜扣，上面刻着两片交叉的叶子。我把它收进衣袋，听见身后的河轻轻响了一声。"),
          cite("en-2"),
        ],
      },
    ],
  },
  {
    id: "chapter-4",
    indexLabel: "第四章",
    title: "入海",
    kicker: "尾声 · 多年以后",
    footnoteIds: ["fn-12", "fn-13"],
    paragraphs: [
      {
        id: "c4-p1",
        segments: [
          text("多年以后，旧城改造，印刷厂拆掉了。高窗、字盘和那面贴值班表的墙，一起变成建筑垃圾。我在废墟里捡到半块铅字，已经认不出原来的字。"),
          cite("fn-12"),
        ],
      },
      {
        id: "c4-p2",
        segments: [
          text("我把它带到入海口。河水在这里放宽，浑黄与蔚蓝彼此推拒，许久才慢慢混在一起。远处有船经过，汽笛声很低，像从很深的过去传来。"),
          cite("fn-13"),
          cite("en-3"),
          text("风把衣袖吹得鼓起来。我忽然想起老周说的，纸上的声音。"),
        ],
      },
    ],
  },
];

const notes: Note[] = [
  {
    id: "fn-1",
    kind: "footnote",
    chapterId: "chapter-1",
    number: "1",
    text: "桐花，即泡桐花。当地有“桐花落尽，春水方生”的旧谚。",
  },
  {
    id: "fn-2",
    kind: "footnote",
    chapterId: "chapter-1",
    number: "2",
    text: "据《河湾渡口志》手抄本，一九五四年洪水中确有屋架自上游漂下，唯所载日期与口述略有出入。",
    sourceLabel: "《河湾渡口志》",
  },
  {
    id: "fn-3",
    kind: "footnote",
    chapterId: "chapter-1",
    number: "3",
    text: "“会移动的路”一说，引自未刊随笔《水上纪年》，作者佚名。",
  },
  {
    id: "fn-4",
    kind: "footnote",
    chapterId: "chapter-1",
    number: "4",
    text: "此碗为外祖父自用，粗陶，口径约十四厘米。碗沿缺口在右侧，饮用时须以左手托底。",
  },
  {
    id: "fn-5",
    kind: "footnote",
    chapterId: "chapter-1",
    number: "5",
    text: "姜汤以老姜、红糖与少量陈皮同煮。当地渡工至今保留此方。",
  },
  {
    id: "fn-6",
    kind: "footnote",
    chapterId: "chapter-2",
    number: "1",
    text: "旧城印刷厂建于一九五八年，原为县报印刷所。",
  },
  {
    id: "fn-7",
    kind: "footnote",
    chapterId: "chapter-2",
    number: "1",
    text: "老周，本名周启明，一九三八年生，十六岁入厂做排字学徒。",
    sourceLabel: "口述访谈，二〇一二年",
  },
  {
    id: "fn-8",
    kind: "footnote",
    chapterId: "chapter-2",
    number: "3",
    text: "",
  },
  {
    id: "fn-9",
    kind: "footnote",
    chapterId: "chapter-2",
    number: "4",
    text: "“纸上的声音”为老周原话。访谈录音现存旧城文化馆，编号 A-○四七。",
  },
  {
    id: "fn-10",
    kind: "footnote",
    chapterId: "chapter-3",
    number: "1",
    text: "渡口旧名“柳津”，清光绪年间《中游水系图》已有标注。",
  },
  {
    id: "fn-11",
    kind: "footnote",
    chapterId: "chapter-3",
    number: "2",
    text: "旧账册现存于作者处，共四十七页，起于一九七二年三月，止于一九七六年七月。",
  },
  {
    id: "fn-12",
    kind: "footnote",
    chapterId: "chapter-4",
    number: "1",
    text: "印刷厂原址现为河岸绿地，仅保留一段旧砖墙作为纪念。",
  },
  {
    id: "fn-13",
    kind: "footnote",
    chapterId: "chapter-4",
    number: "2",
    text: "入海口指本河与海湾交汇处，受潮汐影响，水色分层现象多见于春末。",
  },
  {
    id: "en-1",
    kind: "endnote",
    chapterId: "chapter-2",
    number: "1",
    text: "关于纸边与油墨气味的描写，参考了旧城印刷厂一九七九至一九八四年的生产记录。",
  },
  {
    id: "en-2",
    kind: "endnote",
    chapterId: "chapter-3",
    number: "2",
    text: "铜扣纹样与当地渡工铜饰相近，形制比较见本书附录二。",
  },
  {
    id: "en-3",
    kind: "endnote",
    chapterId: "chapter-4",
    number: "2",
    text: "汽笛声在入海口一带可传约三海里，低潮时尤为清晰。",
  },
];

export const createInitialBook = (): Book => ({
  id: "rivers-and-paper",
  title: "河山入纸",
  subtitle: "一部关于河流、旧城与印刷术的散记",
  author: "沈砚秋",
  chapters: structuredClone(chapters),
  notes: structuredClone(notes),
  endnoteIds: ["en-1", "en-2", "en-3"],
  removedCitations: [],
});
