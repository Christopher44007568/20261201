import { expect, test } from "@playwright/test";

const clearDesk = async (page: import("@playwright/test").Page) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
};

const paragraphSnapshot = async (
  page: import("@playwright/test").Page,
  paragraphId: string,
) =>
  page.locator(`manuscript-editor .paragraph[data-paragraph="${paragraphId}"]`).evaluate(
    (paragraph) => {
      let textPosition = 0;
      const citations: Array<{ label: string; position: number }> = [];
      const visit = (node: Node) => {
        if (node.nodeType === Node.TEXT_NODE) {
          textPosition += node.textContent?.length ?? 0;
          return;
        }
        const element = node as Element;
        if (element.classList.contains("cite-wrap")) {
          citations.push({
            label: element.querySelector(".citation")?.textContent?.trim() ?? "",
            position: textPosition,
          });
          return;
        }
        for (const child of node.childNodes) visit(child);
      };
      visit(paragraph);
      return {
        text: paragraph.textContent?.replace(/\s+/g, "") ?? "",
        citations,
      };
    },
  );

test("scans references, definitions, and endnotes without runtime errors", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await clearDesk(page);

  await expect(page.locator("audit-console .pending")).toContainText("待处理区");
  await expect(
    page.locator("audit-console .issue-card").filter({ hasText: "孤立引用 9" }),
  ).toBeVisible();
  await expect(
    page.locator("audit-console .issue-card").filter({ hasText: "缺少说明" }),
  ).toBeVisible();
  await expect(
    page.locator("audit-console .issue-card").filter({ hasText: "编号 1 重复" }),
  ).toBeVisible();

  await page.locator('audit-console .tab[data-tab="endnotes"]').click();
  await expect(page.locator("audit-console .list-head")).toContainText("尾注清单");
  await expect(page.locator("audit-console .note-card")).toHaveCount(3);
  expect(errors).toEqual([]);
});

test("removing a citation preserves its note, and restoring restores exact position", async ({
  page,
}) => {
  await clearDesk(page);
  const paragraph = page.locator(
    'manuscript-editor .paragraph[data-paragraph="c2-p1"]',
  );
  const before = await paragraphSnapshot(page, "c2-p1");
  const originalNote = await page.evaluate(() => {
    const state = JSON.parse(
      localStorage.getItem("jiaochou-footnote-desk-v1") ?? "{}",
    );
    return state.book.notes.find((note: { id: string }) => note.id === "fn-6").text;
  });

  const citation = paragraph.locator(".cite-wrap").first();
  await citation.hover();
  await citation.locator(".cite-remove").click();

  await expect(paragraph.locator(".citation")).toHaveCount(0);
  const pendingCard = page
    .locator("audit-console .pending-card")
    .filter({ has: page.locator('[data-note="fn-6"]') });
  await expect(pendingCard).toBeVisible();
  await expect(pendingCard).toContainText("原位置 · 第 1 段");
  await expect(pendingCard.locator(".pending-text")).toHaveText(originalNote);

  await page.reload();
  await expect(
    page.locator("audit-console .pending-card").filter({
      has: page.locator('[data-note="fn-6"]'),
    }),
  ).toBeVisible();
  await expect(paragraph.locator(".citation")).toHaveCount(0);

  const restoredPendingCard = page
    .locator("audit-console .pending-card")
    .filter({ has: page.locator('[data-note="fn-6"]') });
  await restoredPendingCard.locator('[data-action="restore-citation"]').click();
  await expect(paragraph.locator(".citation")).toHaveCount(1);
  expect(await paragraphSnapshot(page, "c2-p1")).toEqual(before);
  await expect(
    page.locator('audit-console .pending-card [data-note="fn-6"]'),
  ).toHaveCount(0);

  const persisted = await page.evaluate(() => {
    const state = JSON.parse(
      localStorage.getItem("jiaochou-footnote-desk-v1") ?? "{}",
    );
    return {
      note: state.book.notes.find((item: { id: string }) => item.id === "fn-6")
        .text,
      removed: state.book.removedCitations.length,
    };
  });
  expect(persisted).toEqual({ note: originalNote, removed: 0 });
});

test("renumbers a chapter in reading order and preserves pending notes", async ({
  page,
}) => {
  await clearDesk(page);
  await page.locator("manuscript-editor .primary-button").click();

  await expect(page.locator("manuscript-editor .citation")).toHaveText([
    "1",
    "2",
    "3",
    "4",
    "1",
  ]);
  await expect(
    page.locator("audit-console .issue-card").filter({ hasText: "编号 1 重复" }),
  ).toHaveCount(0);
  await expect(page.locator("audit-console .pending-card")).toHaveCount(1);
});

test("creates a missing definition from an orphan reference", async ({ page }) => {
  await clearDesk(page);
  const orphan = page
    .locator("audit-console .issue-card")
    .filter({ hasText: "孤立引用 9" });
  await orphan.locator('[data-action="create-definition"]').click();

  await expect(page.locator("audit-console .tab.active")).toContainText("脚注定义");
  await expect(page.locator("audit-console textarea")).toBeVisible();
  await page
    .locator("audit-console textarea")
    .fill("补建的脚注说明：此处引文待核。");
  await page.locator('audit-console [data-action="save-note"]').click();
  await page.locator('audit-console .tab[data-tab="issues"]').click();
  await expect(
    page.locator("audit-console .issue-card").filter({ hasText: "孤立引用 9" }),
  ).toHaveCount(0);
});
