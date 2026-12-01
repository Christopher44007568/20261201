import { chromium, type Browser, type Page } from 'playwright'
import { readFileSync } from 'node:fs'

const baseUrl = process.env.APP_URL ?? 'http://127.0.0.1:4173'
const results: Array<{ name: string; ok: boolean; detail?: string }> = []

async function check(name: string, fn: () => Promise<void>) {
  try {
    await fn()
    results.push({ name, ok: true })
  } catch (error) {
    results.push({ name, ok: false, detail: error instanceof Error ? error.message : String(error) })
  }
}

async function gotoTab(page: Page, label: string) {
  await page.getByRole('button', { name: new RegExp(label) }).first().click()
  await page.waitForTimeout(150)
}

async function entryCount(page: Page): Promise<number> {
  const heading = page.locator('h2', { hasText: '书目条目' })
  const match = (await heading.innerText()).match(/（(\d+)）/)
  return Number(match?.[1] ?? 0)
}

async function main() {
  const browser: Browser = await chromium.launch()
  const page = await browser.newPage()
  const requests: string[] = []
  page.on('request', (request) => {
    const url = request.url()
    if (!url.startsWith(baseUrl)) requests.push(url)
  })

  await page.goto(baseUrl)
  await page.waitForSelector('text=参考文献格式核对台')
  await check('页面渲染且无外部网络请求', async () => {
    if (requests.length > 0) throw new Error(`外部请求: ${requests.join(', ')}`)
  })

  await gotoTab(page, '导入与映射')
  await page.getByRole('button', { name: 'BibTeX 示例' }).click()
  await page.waitForTimeout(150)
  await page.getByRole('button', { name: '导入文本' }).click()
  await page.waitForTimeout(200)
  await page.getByRole('button', { name: 'RIS 示例' }).click()
  await page.waitForTimeout(150)
  await page.getByRole('button', { name: '导入文本' }).click()
  await page.waitForTimeout(200)

  await gotoTab(page, '条目核对与修复')
  await check('BibTeX 5 条 + RIS 3 条共导入 8 条记录', async () => {
    if ((await entryCount(page)) !== 8) throw new Error(`实际 ${await entryCount(page)} 条`)
  })

  await gotoTab(page, '重复合并')
  await check('同一文献合并为一个核对组，不重复报错', async () => {
    await page.waitForSelector('text=重复文献合并（1 组）')
    await page.waitForSelector('text=smith2024deep_dup')
  })
  await page.getByRole('button', { name: /一键合并/ }).click()
  await page.waitForSelector('text=未检测到重复文献')
  await check('合并后 3 条同 DOI 记录归并为 1 条（共 6 条）且保留主引用键', async () => {
    await gotoTab(page, '条目核对与修复')
    if ((await entryCount(page)) !== 6) throw new Error(`实际 ${await entryCount(page)} 条`)
    if (!(await page.content()).includes('smith2024deep')) throw new Error('主引用键丢失')
  })

  await gotoTab(page, '正文引用同步')
  const manuscript = readFileSync('public/samples/sample-manuscript.tex', 'utf8')
  await page.locator('textarea').fill(manuscript)
  await check('正文引用键扫描并识别书目缺失键', async () => {
    await page.waitForSelector('text=missing2026key')
  })

  await gotoTab(page, '条目核对与修复')
  await page.getByRole('button', { name: '修复', exact: true }).first().click()
  await page.waitForSelector('.modal')
  const keyField = page.locator('.modal .field-row', { hasText: '引用键' }).locator('input')
  await keyField.fill('smith2024matching')
  await keyField.blur()
  await page.waitForTimeout(300)
  await page.locator('.modal button', { hasText: '✕' }).click()
  await page.waitForTimeout(200)

  await gotoTab(page, '正文引用同步')
  await check('修复引用键后正文自动同步替换', async () => {
    const value = await page.locator('textarea').inputValue()
    if (!value.includes('smith2024matching')) throw new Error('正文未同步新键')
    if (/[\\{,]smith2024deep\b/.test(value)) throw new Error('旧键仍残留')
    await page.waitForSelector('text=正文已同步')
  })

  await check('结构化书目表字段映射向导可导入', async () => {
    await gotoTab(page, '导入与映射')
    await page.getByRole('button', { name: 'CSV 书目表示例' }).click()
    await page.waitForTimeout(150)
    await page.getByRole('button', { name: '导入文本' }).click()
    await page.waitForSelector('text=字段映射')
    await page.getByRole('button', { name: '自动匹配字段' }).click()
    await page.getByRole('button', { name: '确认映射并导入' }).click()
    await page.waitForTimeout(200)
    await gotoTab(page, '条目核对与修复')
    if ((await entryCount(page)) !== 10) throw new Error(`实际 ${await entryCount(page)} 条`)
  })

  await check('可导出修复后的 BibTeX 文件', async () => {
    await gotoTab(page, '来源与导出')
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: '导出修复后 BibTeX' }).click()
    ])
    if (!download.suggestedFilename().endsWith('.bib')) throw new Error('下载文件名异常')
  })

  await browser.close()
  let failed = 0
  for (const item of results) {
    console.log(`${item.ok ? 'PASS' : 'FAIL'}  ${item.name}${item.detail ? ' — ' + item.detail : ''}`)
    if (!item.ok) failed += 1
  }
  if (failed) process.exit(1)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
