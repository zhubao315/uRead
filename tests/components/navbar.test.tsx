// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import Navbar from '../../src/components/Navbar';

afterEach(cleanup);

const SLOGAN = 'READ · REFLECT · REVISIT';

const renderAt = (path: string) =>
  render(<MemoryRouter initialEntries={[path]}><Navbar /></MemoryRouter>);

describe('导航栏品牌标语的去重', () => {
  it('logo 副标语只在桌面端渲染（移动端类名隐藏）', () => {
    renderAt('/');
    const logoSubtitle = screen.getByText(SLOGAN);
    expect(logoSubtitle.className).toContain('hidden');
    expect(logoSubtitle.className).toContain('md:block');
  });

  it('首页移动端品牌栏不重复标语——hero 就在下一屏，同句不连排', () => {
    renderAt('/');
    // 移动端品牌栏（md:hidden 容器）里不该再有标语文本；
    // 全页只剩 logo 副标语（桌面可见）与 hero 主视觉，移动端视口只看到 hero 一次。
    const bar = document.querySelector('.md\\:hidden .container');
    expect(bar?.textContent).not.toContain(SLOGAN);
    expect(screen.getAllByText(SLOGAN)).toHaveLength(1); // 只剩 logo 副标语节点（CSS 隐藏，视口不可见）
  });

  it('非首页页面品牌栏保留标语——那里它是唯一的品牌声音', () => {
    renderAt('/read/');
    expect(screen.getAllByText(SLOGAN).length).toBeGreaterThanOrEqual(2); // logo 副标语 + 品牌栏
    const bar = document.querySelector('.md\\:hidden .container');
    expect(bar?.textContent).toContain(SLOGAN);
  });
});
