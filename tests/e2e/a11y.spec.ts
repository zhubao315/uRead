/**
 * 无障碍门禁：把历次人工 axe 探针固化成 CI。
 *
 * 覆盖代表页矩阵（明/暗两色）、极夜阅读主题、以及静态书籍阅读器。
 * 只跑 WCAG A/AA 标签；best-practice 类不阻断。已知可接受项不在此矩阵中：
 * 笔记正文里作者 Markdown 自带的标题跳级（渲染器不改写作者内容）。
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

// [名称, 路由, 就绪选择器]
const PAGES: Array<[string, string, string]> = [
  ['首页', './', 'main h1'],
  ['公开笔记', 'read', 'a[href*="/read/"]'],
  ['笔记详情', 'read/n-7d8f88e95a01babd', 'article'],
  ['书单 hub', 'booklists', 'main section'],
  ['书单详情', 'booklists/72ea28d70ac7', 'main h2'],
  ['搜索', 'find', 'input'],
  ['阅读入口', 'reader', 'h1'],
  ['工作台', 'workspace', 'main'],
  ['工作台·阅读闭环', 'workspace/loop', 'main'],
  ['书籍索引', 'books/', '#list'],
  ['不存在的地址', 'definitely-missing-page-xyz', 'main h1'],
];

const violationsOf = async (page: Page) => {
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  return results.violations.map((v) => `${v.id} × ${v.nodes.length}：${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join('；')}`);
};

for (const scheme of ['light', 'dark'] as const) {
  test(`代表页零违规（${scheme === 'light' ? '明色' : '暗色'}）`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.emulateMedia({ colorScheme: scheme });
    const failures: string[] = [];
    for (const [label, route, ready] of PAGES) {
      await page.goto(route);
      await expect(page.locator(ready).first(), `${label} 没有渲染出就绪元素`).toBeVisible({ timeout: 20_000 });
      failures.push(...(await violationsOf(page)).map((item) => `${label} · ${item}`));
    }
    expect(failures, `\n${failures.join('\n')}`).toEqual([]);
  });
}

test('笔记详情·极夜阅读主题零违规', async ({ page }) => {
  await page.goto('read/n-7d8f88e95a01babd');
  await expect(page.locator('article')).toBeVisible();
  await page.getByRole('button', { name: '阅读主题：极夜' }).click();
  await expect(page.locator('article')).toHaveAttribute('data-reading-theme', 'night');
  expect(await violationsOf(page)).toEqual([]);
});

test('静态书籍阅读器零违规（明/暗）', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('books/reader.html?id=38036cf7bf29');
  await page.waitForFunction(
    () => Boolean((window as unknown as { __ureadReader?: unknown }).__ureadReader),
    undefined,
    { timeout: 60_000 },
  );
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    // 导航链接有 150ms 颜色过渡：等它结束再采样，否则 axe 量到中间色。
    await page.waitForTimeout(350);
    expect(await violationsOf(page), scheme).toEqual([]);
  }
  // 搜索与标记面板展开态也要零违规（底部抽屉 + 列表结构）。
  await page.locator('#btn-search').click();
  await expect(page.locator('#reader-panel')).toHaveAttribute('aria-expanded', 'true');
  expect(await violationsOf(page), 'panel').toEqual([]);
});
