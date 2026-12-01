import { expect, test } from '@playwright/test'

async function openWorkbench(page: import('@playwright/test').Page) {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '质控工作台' })).toBeVisible()
  await expect(page.locator('.source-row')).toHaveCount(3)
  await page.getByRole('button', { name: /修复审核/ }).click()
  await expect(page.getByRole('heading', { name: '修复审核' })).toBeVisible()
}

test('shows missing vs out-of-range conflict and requires a manual decision', async ({ page }) => {
  await openWorkbench(page)

  const conflictRows = page.locator('.issue-table tr.conflict-row')
  await expect(conflictRows).toHaveCount(2)
  await conflictRows.first().getByRole('button', { name: '人工裁决' }).click()

  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: '同一单元格命中多条规则' })).toBeVisible()
  await expect(dialog.locator('.hit-title-line strong').filter({ hasText: '缺失标记' })).toBeVisible()
  await expect(dialog.locator('.hit-title-line strong').filter({ hasText: '越界数值' })).toBeVisible()

  await dialog.getByRole('button', { name: '采用此规则' }).first().click()
  await expect(conflictRows).toHaveCount(1)

  await page.getByRole('button', { name: /撤销/ }).click()
  await expect(conflictRows).toHaveCount(2)
})

test('batch repair updates hits and undo restores the exact list', async ({ page }) => {
  await openWorkbench(page)

  const rows = page.locator('.issue-table tbody tr')
  const before = await rows.count()
  await page.getByRole('button', { name: /批量修复低风险/ }).click()
  await expect.poll(() => rows.count()).toBe(before - 1)

  await page.getByRole('button', { name: /撤销/ }).click()
  await expect.poll(() => rows.count()).toBe(before)
})

test('high-risk work stays in the queue until each item is confirmed', async ({ page }) => {
  await openWorkbench(page)
  await page.getByRole('button', { name: /批量修复低风险/ }).click()

  const pendingCards = page.locator('.pending-card')
  const queueSize = await pendingCards.count()
  expect(queueSize).toBeGreaterThan(1)

  const highRisk = page.locator('.pending-card:not(.pending-conflict)').first()
  await expect(highRisk).toBeVisible()
  await highRisk.getByRole('button', { name: '确认应用' }).click()
  await expect.poll(() => pendingCards.count()).toBe(queueSize - 1)

  await page.getByRole('button', { name: /撤销/ }).click()
  await expect.poll(() => pendingCards.count()).toBe(queueSize)
})

test('imports multiple localized CSV files at once', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '质控工作台' })).toBeVisible()

  await page.getByRole('button', { name: '导入 CSV', exact: true }).click()
  await page.locator('input[type=file]').setInputFiles([
    {
      name: 'extra_zh.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(
        '受访者编号,调查村,家庭人口,户主年龄,耕地面积,家庭年收入,自来水入户,灌溉条件,外出务工月数,种植收入\n'
        + 'ZH-101,新坪村,4,45,6.5,55000,是,否,3,12000\n',
      ),
    },
    {
      name: 'extra_fr.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(
        'identifiant;village;taille du ménage;âge;surface cultivée;revenu annuel;eau courante;irrigation;mois de migration;revenu agricole\n'
        + 'FR-101;Val Clair;3;39;4,5;41000;oui;non;2;9000\n',
      ),
    },
  ])

  await expect(page.locator('.source-row')).toHaveCount(5)
  await expect(page.locator('.source-row').filter({ hasText: 'extra_zh' })).toBeVisible()
  await expect(page.locator('.source-row').filter({ hasText: 'extra_fr' })).toBeVisible()
})

test('rule priority can be changed and undone', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '质控工作台' })).toBeVisible()
  await page.getByRole('button', { name: /规则与代码本/ }).click()

  const firstRule = page.locator('.rule-card').first()
  await expect(firstRule.locator('.rule-title')).toHaveText('缺失标记')
  await firstRule.getByTitle('降低优先级').click()
  await expect(page.locator('.rule-card').first().locator('.rule-title')).toHaveText('越界数值')

  await page.getByRole('button', { name: /撤销/ }).click()
  await expect(page.locator('.rule-card').first().locator('.rule-title')).toHaveText('缺失标记')
})
