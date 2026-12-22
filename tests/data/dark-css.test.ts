import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * 暗色映射的结构性护栏：CSS 级联没有单元测试环境，这三条断言防止
 * 后续重构误删关键规则导致「浅字浮浅底 / 深字压深底」回归
 * （2026-12-21 走查实测踩过的两个坑，见 CHANGELOG 0.44.0）。
 */
const css = readFileSync(new URL('../../src/index.css', import.meta.url), 'utf8');

describe('暗色模式 CSS 护栏', () => {
  it('阅读主题子树受保护：全局暗色映射不得伸进文章表面内部', () => {
    expect(css).toContain("[data-reading-theme] .bg-white");
    expect(css).toContain("background-color: var(--note-bg)");
  });

  it('系统暗色映射完整：包裹层与品牌文字都在 light-dark() 块里', () => {
    // .bg-page 不映射 = 浅底上浮浅字（实测根因）；text-navy 不映射 = logo 不可见。
    expect(css).toMatch(/\.bg-page \{ background-color: light-dark\(/);
    expect(css).toMatch(/\.text-navy,[\s\S]{0,80}var\(--theme-text\)/);
  });

  it('类名映射只维护一处：显式暗色段不再重复类覆盖（防权重打架回归）', () => {
    // 显式暗色段（meta=dark）只保留 CSS 变量重定义；类覆盖全部走 light-dark()。
    // lastIndexOf：同款选择器在文件前部还有一条单行的 color-scheme 声明。
    const at = css.lastIndexOf(':root:has(> head > meta[name="color-scheme"][content="dark"]) {');
    const explicitBlock = css.slice(at);
    const block = explicitBlock.slice(0, explicitBlock.indexOf('\n}'));
    expect(block).not.toContain('.bg-white');
    expect(block).not.toContain('.text-navy');
    expect(block).toContain('--brand');
  });

  it('品牌色控件在阅读主题内闭环：强调色跟随纸张，不吃全局暗色映射', () => {
    // 0.46.0 实测：系统暗色下 text-brand 被翻成浅蓝 #8fbcff 落在白纸面上 1.94:1。
    expect(css).toContain('[data-reading-theme] .text-brand { color: var(--note-accent) !important; }');
    expect(css).toContain('[data-reading-theme] .border-brand { border-color: var(--note-accent) !important; }');
  });

  it('视图用到的语义色类都有 light-dark 映射：暗色下不保持深色', () => {
    // 0.49.0 全站暗色复扫的根因清单：这些类此前只有亮色值（slate-600 单页 105 处）。
    for (const cls of ['.text-slate-600', '.text-amber-700', '.text-amber-800', '.text-amber-900', '.text-emerald-700', '.text-emerald-800', '.text-green-700', '.text-red-600']) {
      expect(css).toMatch(new RegExp(`${cls.replace('.', '\\.')} \\{ color: light-dark\\(`));
    }
  });

  it('原生控件跟随主题：select 显式 surface/text，阅读主题内回到纸张', () => {
    // 0.52.0：系统暗色下 UA 给 select 画中灰底，4.32:1。
    expect(css).toContain('select { background-color: var(--theme-surface); color: var(--theme-text); }');
    expect(css).toContain('[data-reading-theme] select');
  });

  it('语义色在阅读主题内跟随纸张：正/警示色由主题变量提供', () => {
    expect(css).toContain('[data-reading-theme] .text-emerald-700');
    expect(css).toContain('color: var(--note-positive) !important;');
    expect(css).toContain('color: var(--note-warning) !important;');
  });
});
