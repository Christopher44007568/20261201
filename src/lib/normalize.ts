const TRADITIONAL_PAIRS =
  '雲云 數数 術术 華华 東东 師师 範范 學学 屬属 區区 號号 樓楼 場场 層层 ' +
  '靜静 黃黄 醫医 會会 務务 團团 園园 館馆 圖图 書书 產产 業业 發发 協协 ' +
  '聯联 絡络 處处 辦办 機机 構构 總总 經经 營营 銷销 貿贸 資资 訊讯 網网 電电 ' +
  '腦脑 軟软 體体 應应 開开 關关 創创 環环 衛卫 護护 藥药 檢检 驗验 療疗 ' +
  '養养 復复 興兴 農农 漁渔 獸兽 糧粮 監监 質质 標标 準准 認认 證证 審审 ' +
  '計计 財财 稅税 銀银 保保 險险 顧顾 問问 廣广 傳传 藝艺 遊游 運运 輸输 倉仓 ' +
  '儲储 礦矿 鋼钢 鐵铁 輛辆 築筑 設设 裝装 飾饰 賃赁 諮咨 詢询 補补 習习 ' +
  '訓训 兒儿 職职 專专 縣县 鄉乡 鎮镇 門门 廈厦 寫写 單单 棟栋 鋪铺 廠厂 ' +
  '臺台 灣湾 濱滨 陽阳 陰阴 遼辽 寧宁 蘇苏 閩闽 贛赣 魯鲁 豫豫 粵粤 瓊琼 匯汇 ' +
  '貴贵 陝陕 龍龙 滬沪 漢汉 鵬鹏 慶庆'

const TRADITIONAL_TO_SIMPLIFIED = new Map(
  TRADITIONAL_PAIRS.split(' ').filter(Boolean).map((pair) => [pair[0], pair[1]] as const),
)

const LEGAL_SUFFIXES = [
  '集团有限责任公司',
  '股份有限公司',
  '有限责任公司',
  '集团有限公司',
  '有限公司',
  '集团公司',
  '总公司',
  '分公司',
  '合作社',
  '事务所',
  '工作室',
  '经营部',
  '服务部',
  '公司',
  '集团',
]

const PUNCTUATION_RE = /[\s·•—–_\-，。、；：！？,.;:!?'"“”‘’《》〈〉【】[\]{}（）()]/g

export function simplifyChinese(value: string): string {
  return Array.from(value)
    .map((char) => TRADITIONAL_TO_SIMPLIFIED.get(char) ?? char)
    .join('')
}

export function normalizeText(value: string): string {
  return simplifyChinese(value.normalize('NFKC'))
    .toLowerCase()
    .replace(PUNCTUATION_RE, '')
    .replace(/\u3000/g, '')
}

export function normalizeInstitutionName(value: string): string {
  return normalizeText(value)
    .replace(/[（()）]/g, '')
    .replace(/^[·•\-–—]+|[·•\-–—]+$/g, '')
}

export function stripLegalSuffix(value: string): string {
  let result = normalizeInstitutionName(value)
  let changed = true
  while (changed) {
    changed = false
    for (const suffix of LEGAL_SUFFIXES) {
      if (result.endsWith(suffix) && result.length > suffix.length + 1) {
        result = result.slice(0, -suffix.length)
        changed = true
        break
      }
    }
  }
  return result
}

export function normalizeAddress(value: string): string {
  return normalizeText(value).replace(/[省市自治区特别行政区]/g, '')
}

export function tokenizeAddress(value: string): string[] {
  const normalized = simplifyChinese(value.normalize('NFKC')).toLowerCase()
  const pattern =
    /(?:北京|上海|天津|重庆)市?|[\u4e00-\u9fa5]{2,8}?(?:自治区|特别行政区|省|市|区|县|镇|乡)|[\u4e00-\u9fa5a-z0-9]{2,16}?(?:大道|大街|路|街|弄|巷|胡同)|[0-9]+(?:号楼|号院|号|栋|幢|座|层|室|楼|单元)|[\u4e00-\u9fa5a-z0-9]{2,16}?(?:广场|大厦|中心|园区|花园|公寓|写字楼|商厦|大楼|新村|小区)|[a-z]+[0-9a-z-]*/g
  const tokens = normalized.match(pattern) ?? []
  return Array.from(new Set(tokens.map((token) => normalizeText(token)).filter(Boolean)))
}

export function normalizeExternalId(value: string): string {
  return value
    .normalize('NFKC')
    .toUpperCase()
    .replace(/[^0-9A-Z\u4e00-\u9fa5]/g, '')
}

export function levenshteinSimilarity(left: string, right: string): number {
  if (left === right) return 1
  if (!left || !right) return 0
  const previous = Array.from({ length: right.length + 1 }, (_, index) => index)
  const current = new Array<number>(right.length + 1)
  for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
    current[0] = leftIndex
    for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
      const substitution = previous[rightIndex - 1] + (left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1)
      current[rightIndex] = Math.min(
        previous[rightIndex] + 1,
        current[rightIndex - 1] + 1,
        substitution,
      )
    }
    for (let index = 0; index <= right.length; index += 1) {
      previous[index] = current[index]
    }
  }
  return 1 - previous[right.length] / Math.max(left.length, right.length)
}

export interface AddressComparison {
  kind: 'exact' | 'reordered' | 'partial' | 'none'
  jaccard: number
  sharedTokenCount: number
  tokenCount: number
}

export function compareAddresses(left: string, right: string): AddressComparison {
  if (!left.trim() || !right.trim()) {
    return { kind: 'none', jaccard: 0, sharedTokenCount: 0, tokenCount: 0 }
  }
  const normalizedLeft = normalizeAddress(left)
  const normalizedRight = normalizeAddress(right)
  const leftTokens = tokenizeAddress(left)
  const rightTokens = tokenizeAddress(right)
  const shared = leftTokens.filter((token) => rightTokens.includes(token))
  const union = new Set([...leftTokens, ...rightTokens])
  const jaccard = union.size ? shared.length / union.size : 0

  if (normalizedLeft === normalizedRight) {
    return {
      kind: 'exact',
      jaccard: 1,
      sharedTokenCount: shared.length,
      tokenCount: union.size,
    }
  }

  const sortedLeft = Array.from(normalizedLeft).sort().join('')
  const sortedRight = Array.from(normalizedRight).sort().join('')
  if (sortedLeft === sortedRight && union.size >= 3) {
    return {
      kind: 'reordered',
      jaccard: 1,
      sharedTokenCount: shared.length,
      tokenCount: union.size,
    }
  }

  if (union.size >= 3 && shared.length >= 3 && jaccard >= 0.72) {
    return {
      kind: 'reordered',
      jaccard,
      sharedTokenCount: shared.length,
      tokenCount: union.size,
    }
  }

  if (shared.length >= 2) {
    return {
      kind: 'partial',
      jaccard,
      sharedTokenCount: shared.length,
      tokenCount: union.size,
    }
  }

  return { kind: 'none', jaccard, sharedTokenCount: shared.length, tokenCount: union.size }
}

export function addressesShareRegion(left: string, right: string): boolean {
  const leftTokens = tokenizeAddress(left)
  const rightTokens = tokenizeAddress(right)
  const cityPattern = /^(北京|上海|天津|重庆)市?$/
  const districtPattern = /(?:区|县)$/
  const leftRegions = leftTokens.filter((token) => cityPattern.test(token) || districtPattern.test(token))
  const rightRegions = rightTokens.filter((token) => cityPattern.test(token) || districtPattern.test(token))
  return leftRegions.some((token) => rightRegions.includes(token))
}
