/** 阅读器体验：布局不重叠、字号设置持久化、阅读进度能恢复。 */
import { expect, test } from '@playwright/test';

const BOOK = '38036cf7bf29';

/** 阅读页暴露的调试句柄（全局声明在 book-reader-listen.spec.ts，这里只按需取 view）。 */
interface ReaderHandle {
  view?: { lastLocation?: { fraction?: number } };
}

const readerReady = async (page: import('@playwright/test').Page) => {
  // #title 在 open() 之前就写好了：必须等到控制器与 UI 全部接好（__ureadReader 在最后赋值）。
  await page.waitForFunction(
    () => Boolean((window as unknown as { __ureadReader?: unknown }).__ureadReader),
    undefined,
    { timeout: 30_000 },
  );
};

test('阅读区不被工具栏压住，字号设置生效并持久化', async ({ page }) => {
  await page.goto(`books/reader.html?id=${BOOK}`);
  await readerReady(page);
  const layout = await page.evaluate(() => {
    const stage = document.getElementById('stage')!.getBoundingClientRect();
    const tools = document.querySelector('.bottom-tools');
    const toolsVisible = !!tools && getComputedStyle(tools).display !== 'none';
    return {
      stageBottom: stage.bottom,
      viewport: window.innerHeight,
      toolsTop: toolsVisible ? tools.getBoundingClientRect().top : null,
    };
  });
  // 阅读区不得溢出视口，也不得被底部工具条盖住（旧版 calc 猜高度时移动端被压 157px）。
  expect(layout.stageBottom).toBeLessThanOrEqual(layout.viewport + 1);
  if (layout.toolsTop !== null) expect(layout.stageBottom).toBeLessThanOrEqual(layout.toolsTop + 1);

  await page.evaluate(() => document.getElementById('btn-font-up')?.click());
  const readFont = () => page.evaluate(() => JSON.parse(localStorage.getItem('uread:reader-settings') || '{}').fontSize);
  expect(await readFont()).toBe(19);
  await page.reload();
  await readerReady(page);
  expect(await readFont()).toBe(19);
});

test('阅读进度落盘并在刷新后恢复', async ({ page }) => {
  await page.goto(`books/reader.html?id=${BOOK}`);
  await readerReady(page);
  await page.evaluate(() => {
    const select = document.getElementById('toc') as HTMLSelectElement;
    select.selectedIndex = 6;
    select.dispatchEvent(new Event('change'));
  });
  const key = `uread:book:${BOOK}`;
  // relocate 会先落一个 fraction 为 null 的中间位置：等到真正的进度再断言。
  await page.waitForFunction((k) => {
    const saved = JSON.parse(localStorage.getItem(k) || 'null');
    return typeof saved?.fraction === 'number' && saved.fraction > 0.01;
  }, key, { timeout: 20_000 });
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), key);
  expect(saved.fraction).toBeGreaterThan(0.01);

  await page.reload();
  await readerReady(page);
  await page.waitForFunction(() => {
    const fraction = (window as unknown as { __ureadReader?: ReaderHandle }).__ureadReader?.view?.lastLocation?.fraction;
    return typeof fraction === 'number';
  });
  const restored = await page.evaluate(() => (
    window as unknown as { __ureadReader?: ReaderHandle }
  ).__ureadReader?.view?.lastLocation?.fraction);
  expect(restored).toBeGreaterThan(saved.fraction * 0.8);
});

/** 首屏是封面/空白页：翻一页并等到正文渲染出来。 */
const goToContent = async (page: import('@playwright/test').Page) => {
  await page.locator('#next').click();
  await page.waitForFunction(
    () => (((window as unknown as { __ureadReader?: { view: { renderer: { getContents: () => Array<{ doc: Document }> } } } })
      .__ureadReader?.view.renderer.getContents()[0]?.doc?.body?.textContent) || '').trim().length > 40,
    undefined,
    { timeout: 15_000 },
  );
};

/** 在阅读器 iframe 里选中一个可读段落（模拟用户拖选）。 */
const selectParagraph = (page: import('@playwright/test').Page) => page.evaluate(() => {
  const view = (window as unknown as { __ureadReader: { view: { renderer: { getContents: () => Array<{ doc: Document }> } } } }).__ureadReader.view;
  const doc = view.renderer.getContents()[0]?.doc;
  if (!doc) throw new Error('没有渲染中的文档');
  const target = [...doc.querySelectorAll('p')].find((p) => (p.textContent || '').trim().length > 10) || doc.body;
  const range = doc.createRange();
  range.selectNodeContents(target);
  const selection = doc.getSelection()!;
  selection.removeAllRanges();
  selection.addRange(range);
  doc.dispatchEvent(new Event('selectionchange'));
});

test('标记选中文字后持久化，刷新后仍在标记夹里', async ({ page }) => {
  await page.goto(`books/reader.html?id=${BOOK}`);
  await readerReady(page);
  await goToContent(page);
  await selectParagraph(page);
  const mark = page.locator('#btn-mark');
  await expect(mark).toBeEnabled();
  await mark.click();
  const key = `uread:highlights:${BOOK}`;
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]'), key);
  expect(saved).toHaveLength(1);
  expect(saved[0].cfi).toMatch(/^epubcfi\(/);

  await page.reload();
  await readerReady(page);
  await expect(page.locator('#marks-count')).toHaveText('1');
  await page.locator('#btn-marks').click();
  await expect(page.locator('#marks-list li')).toHaveCount(1);
});

test('书内搜索当前章节：给出结果并把命中词高亮', async ({ page }) => {
  await page.goto(`books/reader.html?id=${BOOK}`);
  await readerReady(page);
  await goToContent(page);
  // 搜当前页真实存在的词，不依赖某本书的固定文案。
  const query = await page.evaluate(() => {
    const doc = (window as unknown as { __ureadReader: { view: { renderer: { getContents: () => Array<{ doc: Document }> } } } })
      .__ureadReader.view.renderer.getContents()[0]?.doc;
    return ((doc?.body?.textContent || '').match(/[\u4e00-\u9fff]{3,6}/) || ['知识'])[0];
  });
  await page.locator('#btn-search').click();
  await page.locator('#search-input').fill(query);
  await page.locator('#search-form button[type="submit"]').click();
  await expect(page.locator('#search-results li').first()).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('#search-status')).toHaveText(/找到 \d+ 处/);
  await expect(page.locator('#search-results mark').first()).toBeVisible();
});
