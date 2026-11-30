import { chromium } from "playwright";

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
const errors = [];
page.on("console", (message) => {
  if (message.type() === "error") errors.push(message.text());
});
page.on("pageerror", (error) => errors.push(error.message));

function expect(condition, message) {
  if (!condition) throw new Error(message);
}

await page.goto("http://127.0.0.1:4173/", { waitUntil: "networkidle" });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });

expect(
  (await page.locator(".panel-title-row h2").innerText()).includes("8 组"),
  "初始应有 8 个意见组",
);

await page.getByRole("button", { name: "全选当前视图" }).click();
await page.getByRole("button", { name: "合并所选" }).click();
await page.getByRole("button", { name: /合并 8 组/ }).click();
await page.waitForTimeout(250);
expect(
  (await page.locator(".panel-title-row h2").innerText()).includes("1 组"),
  "批量合并后应只剩 1 个意见组",
);
expect(
  (await page.locator(".opinion-card.has-invalid").count()) === 1,
  "合并后应保留失效来源状态",
);

await page.locator('button[title^="撤销最近操作"]').click();
await page.waitForTimeout(200);
expect(
  (await page.locator(".panel-title-row h2").innerText()).includes("8 组"),
  "撤销后应恢复 8 个意见组",
);

const firstGroup = page.locator(".opinion-card").filter({
  hasText: "理论框架需要补充公平性维度",
});
await firstGroup.getByRole("button", { name: "拆分" }).click();
await page.getByRole("button", { name: "拆分为 2 组" }).click();
await page.waitForTimeout(200);
expect(
  (await page.locator(".panel-title-row h2").innerText()).includes("9 组"),
  "拆分后应变为 9 个意见组",
);
expect(
  (await page.locator(".opinion-list .opinion-card").count()) === 9,
  "拆分不得丢失来源组",
);

await page.getByRole("button", { name: "整理段落" }).click();
const checks = page.locator(".paragraph-check");
await checks.nth(0).click();
await checks.nth(1).click();
await page.getByRole("button", { name: "移动并重算锚点" }).click();
await page.waitForTimeout(250);
expect(
  (await page.locator(".paper-status-row").innerText()).includes("已重定位"),
  "批量移动段落后应显示重定位状态",
);
expect(
  (await page.locator(".paper-status-row").innerText()).includes("1 条明确失效"),
  "重定位后仍应明确保留失效锚点",
);

await page.getByRole("button", { name: "导出汇总" }).click();
const unmergedMetric = Number(
  await page.locator(".export-metrics .accent strong").innerText(),
);
const unmergedRows = await page.locator(".unmerged-row").count();
expect(unmergedMetric === unmergedRows, "导出未合并数量应与逐项列表一致");
expect(
  (await page.locator(".export-validation").innerText()).includes("未合并数量一致"),
  "导出面板应显示一致性校验",
);

await page.screenshot({ path: "/tmp/review-ui-export.png", fullPage: true });
await page.locator(".modal-head .icon-button").click();
await page.getByRole("button", { name: "导入意见" }).click();
await page.getByRole("button", { name: "填入示例" }).click();
expect(
  (await page.locator(".import-check").innerText()).includes("2 条批注"),
  "导入示例应通过格式校验",
);
await page.getByRole("button", { name: /导入 2 条批注/ }).click();
await page.waitForTimeout(200);
expect(
  (await page.locator(".panel-title-row h2").innerText()).includes("11 组"),
  "导入两位审稿批注后应新增 2 个意见组",
);

expect(errors.length === 0, `浏览器控制台错误：${errors.join(" | ")}`);
console.log(
  JSON.stringify({
    groupsAfterSplit: 9,
    groupsAfterImport: 11,
    unmergedMetric,
    unmergedRows,
    consoleErrors: errors.length,
  }),
);

await browser.close();
