import type { AppState, LabelEntry } from './types';

const seedEntries: LabelEntry[] = [
  {
    id: 'EX-001',
    section: 'A 厅 · 陶瓷',
    titleZh: '青花缠枝莲纹梅瓶',
    titleEn: 'Blue-and-White Prunus Vase with Lotus Scrolls',
    bodyZh: '此梅瓶为明代永乐年间景德镇窑烧造，釉面莹润，青花发色浓艳。瓶身绘缠枝莲纹，寓意连绵不绝。',
    bodyEn:
      'This prunus vase was fired at the Jingdezhen kilns during the Yongle reign of the Ming dynasty. The glaze is lustrous, and the cobalt-blue painting is vivid.',
  },
  {
    id: 'EX-002',
    section: 'A 厅 · 陶瓷',
    titleZh: '汝窑天青釉盘',
    titleEn: 'Ru Ware Sky-Blue Glazed Dish',
    bodyZh: '汝窑为宋代五大名窑之一，此盘通体施天青釉，开片细密，底有芝麻挣钉痕。',
    bodyEn:
      'Ru ware is counted among the five great kilns of the Song dynasty. This dish is covered overall in a sky-blue glaze with fine crackle.',
  },
  {
    id: 'EX-003',
    section: 'B 厅 · 书画',
    titleZh: '溪山行旅图（摹本）',
    titleEn: 'Travelers Among Mountains and Streams (Facsimile)',
    bodyZh: '原作为北宋范宽所作绢本立轴，此摹本依高清影像复刻，用于展厅长期陈列以保护原作。',
    bodyEn:
      'The original hanging scroll on silk was painted by Fan Kuan of the Northern Song. This facsimile allows long-term display while protecting the original.',
  },
];

export function seedState(): AppState {
  const published: AppState['published'] = {};
  for (const entry of seedEntries) published[entry.id] = { ...entry };
  return {
    published,
    branches: { edit: {}, review: {} },
    glossary: [
      { id: 'g1', zh: '青花', en: 'blue-and-white', note: '釉下钴蓝彩绘瓷器' },
      { id: 'g2', zh: '汝窑', en: 'Ru ware', note: '宋代名窑，译名首字母大写' },
      { id: 'g3', zh: '开片', en: 'crackle', note: '釉面自然裂纹' },
    ],
  };
}
