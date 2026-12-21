/** PWA 可安装性与阅读主题：GitHub Pages 子路径必须正确，主题设置要能持久化。 */
import { expect, test } from '@playwright/test';

test('PWA manifest 使用 /uRead/ 作为 start_url 与 scope', async ({ page, request }) => {
  const response = await request.get('manifest.webmanifest');
  expect(response.ok()).toBeTruthy();
  const manifest = await response.json();
  expect(manifest.start_url).toBe('/uRead/');
  expect(manifest.scope).toBe('/uRead/');
  expect(manifest.display).toBe('standalone');
  expect(manifest.icons.length).toBeGreaterThanOrEqual(2);

  await page.goto('./');
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/uRead/manifest.webmanifest');
});

test('阅读主题可切换、作用于正文并在刷新后保留', async ({ page }) => {
  await page.goto('read');
  await page.locator('a[href*="/read/"]').first().click();
  const article = page.locator('article');
  await expect(article).toBeVisible();
  await expect(article).toHaveAttribute('data-reading-theme', 'paper');

  await page.getByRole('button', { name: '阅读主题：羊皮纸' }).click();
  await expect(article).toHaveAttribute('data-reading-theme', 'sepia');
  await expect(article).toHaveCSS('background-color', 'rgb(246, 241, 231)');

  await page.reload();
  await expect(article).toHaveAttribute('data-reading-theme', 'sepia');

  await page.getByRole('button', { name: '阅读主题：护眼绿' }).click();
  await expect(article).toHaveCSS('background-color', 'rgb(199, 237, 204)');
});

test('离线：读过的笔记还能读，没访问过的页面给出可见提示而不是白屏', async ({ page, context }) => {
  test.setTimeout(90_000);
  // 在线预热：列表 → 第一篇详情，并确保 Service Worker 已接管。
  await page.goto('./read');
  await page.locator('a[href*="/read/"]').first().click();
  await expect(page.locator('article')).toBeVisible();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 20_000 });
  const visited = page.url();
  // 再刷一次：让这一页的全部请求都经过 SW 写入缓存。
  await page.reload();
  await expect(page.locator('article')).toBeVisible();

  await context.setOffline(true);
  // 访问过的详情：正文仍可读（详情 JSON 按需缓存）。
  await page.goto(visited);
  await expect(page.locator('article')).toBeVisible();

  // 没访问过的路由：chunk 不在缓存里，必须显示可理解的错误块而不是白屏。
  await page.goto('./workspace');
  await expect(page.getByRole('heading', { name: /当前离线|加载失败/ })).toBeVisible();
});
