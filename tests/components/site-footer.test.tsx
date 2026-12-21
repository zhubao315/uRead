// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';

import SiteFooter from '../../src/components/SiteFooter';
import { SITE_BASE, SUPPORT_URL } from '../../src/config';

afterEach(cleanup);

describe('全站页脚', () => {
  const footer = () => render(<MemoryRouter><SiteFooter /></MemoryRouter>);

  it('常驻 RSS 订阅与内容入口', () => {
    footer();
    const rss = screen.getByTitle('订阅最新读书笔记（RSS）');
    expect(rss.getAttribute('href')).toBe(`${SITE_BASE}rss.xml`);
    expect(screen.getByRole('link', { name: '全部书单' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '全部笔记' })).toBeInTheDocument();
  });

  it('站级导航齐全：书库、搜索、文档、管理工作台（原首页页脚的入口全部收敛于此）', () => {
    footer();
    expect(screen.getByRole('link', { name: '书库' }).getAttribute('href')).toBe(`${SITE_BASE}books/`);
    expect(screen.getByRole('link', { name: '搜索' }).getAttribute('href')).toBe('/find');
    expect(screen.getByRole('link', { name: '文档' }).getAttribute('href')).toBe(`${SITE_BASE}docs/`);
    expect(screen.getByRole('link', { name: '管理工作台' }).getAttribute('href')).toBe('/workspace');
  });

  it('支持入口跟随配置：没配账号就不渲染，绝不放编造链接', () => {
    footer();
    const support = screen.queryByRole('link', { name: /支持我/ });
    if (SUPPORT_URL) {
      expect(support).toBeInTheDocument();
      expect(support?.getAttribute('href')).toBe(SUPPORT_URL);
    } else {
      expect(support).toBeNull();
    }
  });

  it('首页不自建站级页脚：全站只有 SiteFooter 一个（回归：曾叠出双重页脚）', () => {
    const home = readFileSync(
      path.join(__dirname, '../../src/views/ContentHomeView.tsx'),
      'utf-8',
    );
    expect(home).not.toContain('<footer');
  });
});
