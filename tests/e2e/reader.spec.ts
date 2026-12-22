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
