// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';

import SiteFooter from '../../src/components/SiteFooter';
import { SUPPORT_URL } from '../../src/config';

afterEach(cleanup);

describe('全站页脚', () => {
  const footer = () => render(<MemoryRouter><SiteFooter /></MemoryRouter>);

  it('常驻 RSS 订阅与内容入口', () => {
    footer();
    const rss = screen.getByTitle('订阅最新读书笔记（RSS）');
    expect(rss.getAttribute('href')).toBe('/uRead/rss.xml');
    expect(screen.getByRole('link', { name: '全部书单' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '全部笔记' })).toBeInTheDocument();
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
});
