/**
 * 阅读器布局护栏。
 *
 * 2026-12 实测踩过的坑：阅读区高度用 calc(100dvh - 120px/168px) 猜 chrome 高度，
 * 移动端工具栏换行到 325px 后阅读区被压住 157px（分页按更大高度排版，每页最后
 * 几行永远看不见）；站点底部导航还正好盖住阅读器自己的底部工具条（同一 56px）。
 */
// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const html = readFileSync(new URL('../../book-library/reader.html', import.meta.url), 'utf8');
const css = readFileSync(new URL('../../book-library/css/reader.css', import.meta.url), 'utf8');

describe('阅读器布局', () => {
  it('不再用 calc(100dvh - N) 猜 chrome 高度：阅读区由整列 flex 分配', () => {
    expect(html).not.toMatch(/height:\s*calc\(100dvh\s*-/);
    expect(css).not.toMatch(/height:\s*calc\(100dvh\s*-/);
    expect(css).toMatch(/body \{[^}]*display: flex;[^}]*flex-direction: column;/);
  });

  it('底部工具条正常阅读时在流内，只有沉浸模式才固定覆盖', () => {
    const base = css.slice(css.indexOf('\n.bottom-tools {'), css.indexOf('.bottom-tools button {'));
    expect(base).not.toContain('position: fixed');
    const immersive = css.slice(css.indexOf('html.reader-immersive .bottom-tools'), css.indexOf('html.reader-immersive #stage'));
    expect(immersive).toContain('position: fixed');
  });

  it('阅读页隐藏站点移动端底部导航：不盖住阅读器工具栏', () => {
    expect(html).toContain('<body class="reader-page">');
    expect(css).toContain('.reader-page .uread-bottom-nav { display: none; }');
  });

  it('方向键翻页避开表单控件：焦点在 select/input 时不劫持', () => {
    const handler = html.slice(html.indexOf("addEventListener('keydown'"), html.indexOf('const flatten'));
    expect(handler).toContain("closest('input, select, textarea, button, #player, #player-mini')");
  });
});
