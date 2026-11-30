import { expect, test } from '@playwright/test';

declare global {
  interface Window {
    __dedupeAudit?: {
      getState(): {
        busy: boolean;
        workerActive: boolean;
        workerReleased: boolean;
        phase: string | null;
        stage1Complete: boolean;
        stage2Complete: boolean;
        stage1Processed: number;
        totalFiles: number;
        storedRecords: boolean;
        exactGroups: number;
        candidates: number;
        hashesThisRun: number;
      };
    };
    __pickQueue?: FileSystemDirectoryHandle[];
  }
}

test('暂停、刷新后跳过已完成摘要并释放 Worker', async ({ page }) => {
  await page.goto('/');

  const seeded = await page.evaluate(async () => {
    const storage = await navigator.storage.getDirectory();
    const alpha = await storage.getDirectoryHandle('alpha', { create: true });
    const beta = await storage.getDirectoryHandle('beta', { create: true });

    async function write(
      directory: FileSystemDirectoryHandle,
      name: string,
      content: string,
    ): Promise<void> {
      const handle = await directory.getFileHandle(name, { create: true });
      const writable = await handle.createWritable();
      await writable.write(content);
      await writable.close();
    }

    for (let index = 0; index < 700; index += 1) {
      await write(alpha, `alpha-${String(index).padStart(4, '0')}.bin`, `alpha-${index}-${'a'.repeat(2048)}`);
    }
    for (let index = 0; index < 500; index += 1) {
      await write(beta, `beta-${String(index).padStart(4, '0')}.bin`, `beta-${index}-${'b'.repeat(2048)}`);
    }
    await write(alpha, 'conflict.txt', 'content-from-alpha');
    await write(beta, 'conflict.txt', 'content-from-beta');
    await write(alpha, 'exact-one.bin', 'identical-payload');
    await write(beta, 'exact-two.bin', 'identical-payload');

    window.__pickQueue = [alpha, beta];
    window.showDirectoryPicker = async () => {
      const next = window.__pickQueue?.shift();
      if (!next) throw new DOMException('No more handles', 'AbortError');
      return next;
    };
    return { alpha: alpha.name, beta: beta.name };
  });

  expect(seeded).toEqual({ alpha: 'alpha', beta: 'beta' });
  await page.locator('.add-directory').click();
  await expect(page.locator('.root-pill')).toHaveCount(1);
  await page.locator('.add-directory').click();
  await expect(page.locator('.root-pill')).toHaveCount(2);
  await page.getByRole('button', { name: /开始两阶段扫描/ }).click();

  await expect
    .poll(
      async () =>
        page.evaluate(() => {
          const state = window.__dedupeAudit?.getState();
          return state?.busy ? state.stage1Processed : 0;
        }),
      { timeout: 30_000, intervals: [40, 60, 100] },
    )
    .toBeGreaterThanOrEqual(360);

  await page.getByRole('button', { name: /暂停并保存/ }).click();
  await expect
    .poll(
      async () =>
        page.evaluate(() => {
          const state = window.__dedupeAudit?.getState();
          return state ? !state.busy && state.phase === 'paused' && state.workerReleased : false;
        }),
      { timeout: 20_000 },
    )
    .toBe(true);

  const paused = await page.evaluate(() => window.__dedupeAudit!.getState());
  expect(paused.stage1Processed).toBeGreaterThanOrEqual(300);
  expect(paused.workerActive).toBe(false);

  await page.reload();
  await expect(page.locator('.session-item')).toHaveCount(1);
  await page.locator('.session-item').click();
  await page.getByRole('button', { name: '继续扫描' }).click();

  await expect
    .poll(
      async () =>
        page.evaluate(() => {
          const state = window.__dedupeAudit?.getState();
          return state ? state.phase === 'complete' && state.workerReleased : false;
        }),
      { timeout: 30_000 },
    )
    .toBe(true);

  const finished = await page.evaluate(() => window.__dedupeAudit!.getState());
  expect(finished.totalFiles).toBe(1204);
  expect(finished.hashesThisRun).toBeLessThan(1204 - paused.stage1Processed + 20);
  expect(finished.workerReleased).toBe(true);
  expect(finished.exactGroups).toBeGreaterThanOrEqual(1);
  expect(finished.candidates).toBeGreaterThanOrEqual(1);
  await page.screenshot({ path: 'test-results/audit-result.png', fullPage: true });
});
