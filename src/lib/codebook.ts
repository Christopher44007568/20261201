import type { Codebook, Locale } from './types'

const indexCodebook: Codebook = {
  id: 'rural-household-2026',
  name: '乡村家庭生计与公共服务调查',
  version: 'v3.2',
  updatedAt: '2026-10-18',
  missingMarkers: ['', 'NA', 'N/A', 'NULL', 'null', '.', '-99', '-98', '9999', '不详', '拒答', '缺失'],
  fields: [
    {
      key: 'respondent_id',
      label: '受访者编号',
      labels: { zh: '受访者编号', en: 'Respondent ID', fr: 'Identifiant du répondant' },
      aliases: ['respondent_id', 'respondent id', 'respondent', 'id', '受访者编号', '问卷编号', 'identifiant', 'répondant'],
      type: 'text',
      required: true,
    },
    {
      key: 'village',
      label: '调查村',
      labels: { zh: '调查村', en: 'Village', fr: 'Village' },
      aliases: ['village', 'site', 'community', '调查村', '村庄', '村名', 'site enquêté'],
      type: 'text',
      required: true,
    },
    {
      key: 'household_size',
      label: '家庭人口',
      labels: { zh: '家庭人口', en: 'Household size', fr: 'Taille du ménage' },
      aliases: ['household_size', 'household size', 'hh_size', 'hhsize', '家庭人口', '家庭人数', 'taille du ménage', 'taille menage'],
      type: 'number',
      required: true,
      unit: '人',
      min: 1,
      max: 18,
    },
    {
      key: 'age',
      label: '户主年龄',
      labels: { zh: '户主年龄', en: 'Head age', fr: 'Âge du chef de ménage' },
      aliases: ['age', 'head_age', 'household_head_age', '户主年龄', '年龄', 'âge', 'age du chef'],
      type: 'number',
      required: true,
      unit: '岁',
      min: 18,
      max: 105,
    },
    {
      key: 'land_area',
      label: '耕地面积',
      labels: { zh: '耕地面积', en: 'Cultivated land', fr: 'Surface cultivée' },
      aliases: ['land_area', 'cultivated_land', 'farmland', '耕地面积', '土地面积', 'surface cultivée', 'superficie cultivee'],
      type: 'number',
      required: false,
      unit: '亩',
      min: 0,
      max: 2000,
    },
    {
      key: 'annual_income',
      label: '家庭年收入',
      labels: { zh: '家庭年收入', en: 'Annual income', fr: 'Revenu annuel' },
      aliases: ['annual_income', 'income', 'hh_income', '家庭年收入', '年收入', 'revenu annuel', 'revenu'],
      type: 'number',
      required: false,
      unit: '元',
      min: 0,
      max: 500000,
    },
    {
      key: 'water_access',
      label: '自来水入户',
      labels: { zh: '自来水入户', en: 'Piped water', fr: 'Eau courante' },
      aliases: ['water_access', 'piped_water', '自来水入户', '是否有自来水', 'eau courante', 'acces eau'],
      type: 'category',
      required: true,
      missingValues: ['不清楚'],
    },
    {
      key: 'irrigation',
      label: '灌溉条件',
      labels: { zh: '灌溉条件', en: 'Irrigation', fr: 'Irrigation' },
      aliases: ['irrigation', 'irrigated', '灌溉条件', '能否灌溉', 'irrigation possible'],
      type: 'category',
      required: false,
      skipWhen: {
        field: 'water_access',
        operator: 'equals',
        value: 'no',
        description: '未接入自来水时不询问灌溉条件',
      },
    },
    {
      key: 'migration_months',
      label: '外出务工月数',
      labels: { zh: '外出务工月数', en: 'Migration months', fr: 'Mois de migration' },
      aliases: ['migration_months', 'work_months', '外出务工月数', '务工月数', 'mois de migration', 'mois travail'],
      type: 'number',
      required: false,
      unit: '月',
      min: 0,
      max: 12,
      skipWhen: {
        field: 'household_size',
        operator: 'equals',
        value: 1,
        description: '单人户不应填写外出务工月数',
      },
    },
    {
      key: 'crop_income',
      label: '种植收入',
      labels: { zh: '种植收入', en: 'Crop income', fr: 'Revenu agricole' },
      aliases: ['crop_income', 'farm_income', '种植收入', '农业收入', 'revenu agricole', 'revenu cultures'],
      type: 'number',
      required: false,
      unit: '元',
      min: 0,
      max: 300000,
      skipWhen: {
        field: 'land_area',
        operator: 'equals',
        value: 0,
        description: '无耕地时不询问种植收入',
      },
    },
  ],
}

export const SAMPLE_CODEBOOK = indexCodebook

export const LOCALE_LABELS: Record<Locale, string> = {
  zh: '中文',
  en: 'English',
  fr: 'Français',
}

export function fieldLabel(codebook: Codebook, fieldKey: string, locale: Locale = 'zh'): string {
  const field = codebook.fields.find((candidate) => candidate.key === fieldKey)
  return field?.labels[locale] ?? field?.label ?? fieldKey
}
