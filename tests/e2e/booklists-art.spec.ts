/** 书单配图接入回归：49 张策展 WebP 全部接入且互不重复；未接入条目
 * （webp 生成 BLOCKED——图像服务凭证不可用，当前存在）诚实走确定性 SVG 回退，
 * 不允许空 src 或破图。断言不硬编码卡片总数：lists-sync 会增量加条目。 */
import { expect, test, type Page } from '@playwright/test';

const CURATED_WEBP = 49; // 已生成并接入 manifest 的策展封面数（media/curated-manifest.json）

/** 策展清单异步加载；等 49 张 WebP 的 src 全部就位再断言，避免竞态。
 * 注意不能等 image.complete：懒加载图未进视口时永远不加载。 */
async function waitForCuratedCovers(page: Page) {
  await page.waitForFunction(
    (curated) => {
      const images = [...document.querySelectorAll('main section > ul.grid > li img')];
      if (images.length === 0) return false;
      const webp = images.filter((image) =>
        (image.getAttribute('src') ?? '').includes('/media/booklists/')
      );
      return webp.length >= curated;
    },
    CURATED_WEBP,
    { timeout: 15_000 }
  );
}

test('书单页 49 张策展封面已接入且使用 cover 裁切', async ({ page }) => {
  await page.goto('booklists/');
  await waitForCuratedCovers(page);

  const cards = page.locator('main section > ul.grid > li');
  const images = page.locator('main section > ul.grid > li img');
  await expect(images).toHaveCount(await cards.count()); // 每卡恰一图，无空图

  const sources = await images.evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute('src') ?? '')
  );
  for (const src of sources) expect(src.length).toBeGreaterThan(0); // 无缺失 src
  const webp = sources.filter((src) => src.includes('/media/booklists/'));
  expect(webp).toHaveLength(CURATED_WEBP);
  expect(new Set(webp).size).toBe(CURATED_WEBP); // 49 张互不重复
  for (const src of webp) expect(src).toMatch(/\/uRead\/media\/booklists\/[^/]+\.webp$/);

  const first = images.first();
  await expect(first).toHaveAttribute('loading', 'lazy');
  await expect(first).toHaveJSProperty('complete', true);
  expect(await first.evaluate((node) => (node as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  expect(await first.evaluate((node) => getComputedStyle(node).objectFit)).toBe('cover');
});

test('移动端书单封面不溢出视口', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('booklists/');
  await waitForCuratedCovers(page);

  const image = page.locator('main section > ul.grid > li img').first();
  await expect(image).toBeVisible();
  await image.scrollIntoViewIfNeeded();
  const box = await image.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.width).toBeLessThanOrEqual(390);
  expect(box!.height).toBeGreaterThan(0);
});
