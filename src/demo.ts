import type { AsrSegment, FinalParagraph, Speaker } from "./types";

export const demoSepakers: Speaker[] = [
  {
    id: "sp_lin",
    name: "林秀英",
    role: "讲述者",
    color: "#B45F3C",
    initials: "林",
    note: "林阿姨|秀英"
  },
  {
    id: "sp_zhou",
    name: "周明远",
    role: "访谈者",
    color: "#3F7168",
    initials: "周",
    note: "周老师"
  },
  {
    id: "sp_chen",
    name: "陈国安",
    role: "同行者",
    color: "#5F6F8F",
    initials: "陈",
    note: "陈师傅|老陈"
  },
  {
    id: "sp_note",
    name: "记录者",
    role: "文本标注",
    color: "#8A7A5C",
    initials: "记",
    note: "旁注|环境声"
  }
];

const asrLines = [
  "[00:00:12] 周明远：阿姨，您还记得第一次到码头的那天吗？",
  "[00:00:20] 林秀英：那时候我十七岁，刚下过雨，码头的石阶上全是泥。",
  "[00:00:28] 林秀英：我提着一个蓝布包袱，从下关一路走到江边，脚都磨破了。",
  "[00:00:36] 周明远：当时是谁介绍您来的？",
  "[00:00:41] 林秀英：是我表姐，她在三号仓库做记工员。",
  "[00:00:48] 林秀英：她跟我说，码头虽然累，但是能吃饱饭。",
  "[00:00:54] 陈国安：哎，那时候三号仓库的门朝西开，对吧？",
  "[00:01:00] 林秀英：对，门朝西，下午太阳晒得人睁不开眼。",
  "[00:01:08] 林秀英：我们女的多数在仓库里分拣茶叶和布匹。",
  "[00:01:16] 周明远：一天要做多久？",
  "[00:01:20] 林秀英：从天亮做到天黑，中间有一顿饭，是拿饭票换的。",
  "[00:01:29] 林秀英：遇到船晚到，就要一直等，等到江面上的灯都亮了。",
  "[00:01:38] 陈国安：我记得有一年发大水，码头停了三天。",
  "[00:01:45] 林秀英：那次水都漫到仓库门槛了，我们把货往楼上搬。",
  "[00:01:52] 林秀英：第二天水退了，大家又照常去上工。",
  "[00:01:58] 周明远：您那时候会害怕吗？",
  "[00:02:04] 林秀英：怕也没用，活总得有人做。"
];

const finalLines = [
  "周明远：阿姨，您还记得第一次到码头的那天吗？",
  "林秀英：那时候我十七岁，刚下过雨，码头的石阶上全是泥。我提着一个蓝布包袱，从下关一路走到江边，脚都磨破了。",
  "周明远：当时是谁介绍您来的？",
  "林秀英：是我表姐，她在三号仓库做记工员。她跟我说，码头虽然累，但是能吃饱饭。",
  "陈国安：哎，那时候三号仓库的门朝西开，对吧？",
  "林秀英：对，门朝西，下午太阳晒得人睁不开眼。我们女的多数在仓库里分拣茶叶和布匹。",
  "周明远：一天要做多久？",
  "林秀英：从天亮做到天黑，中间有一顿饭，是拿饭票换的。遇到船晚到，就要一直等，等到江面上的灯都亮了。",
  "陈国安：我记得有一年发大水，码头停了三天。",
  "林秀英：那次水都漫到仓库门槛了，我们把货往楼上搬。第二天水退了，大家又照常去上工。",
  "周明远：您那时候会害怕吗？",
  "林秀英：怕也没用，活总得有人做。"
];

const speakerCsv = [
  "姓名,角色,别名,颜色",
  "林秀英,讲述者,林阿姨|秀英,#B45F3C",
  "周明远,访谈者,周老师,#3F7168",
  "陈国安,同行者,陈师傅|老陈,#5F6F8F",
  "记录者,文本标注,旁注|环境声,#8A7A5C"
].join("\n");

function parseAsrFallback(lines: string[]): AsrSegment[] {
  return lines.map((line, index) => {
    const match = line.match(/^\[(.+?)\]\s*(.+?)：(.+)$/);
    return {
      id: `asr_${index + 1}`,
      time: match?.[1] ?? "",
      speakerName: match?.[2] ?? "未标注",
      text: match?.[3] ?? line
    };
  });
}

function parseFinalFallback(lines: string[]): FinalParagraph[] {
  return lines.map((line, index) => {
    const match = line.match(/^(.+?)：(.+)$/);
    return {
      id: `final_${index + 1}`,
      speakerName: match?.[1] ?? "未标注",
      text: match?.[2] ?? line
    };
  });
}

export const demoAsr: AsrSegment[] = parseAsrFallback(asrLines);
export const demoFinal: FinalParagraph[] = parseFinalFallback(finalLines);
export const demoAsrText = asrLines.join("\n");
export const demoFinalText = finalLines.join("\n");
export const demoSpeakerCsv = speakerCsv;
