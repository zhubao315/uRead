/** Content Edition 首页 / 书单中枢 / 分组搜索：只渲染真实产物，验证两类内容不混流。 */
// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import ContentHomeView from '../../src/views/ContentHomeView';
import BooklistsHubView from '../../src/views/BooklistsHubView';
import FindView from '../../src/views/FindView';

const note = {
  slug: 'B1-文学虚构__三体', title: '三体', author: '刘慈欣', category: 'B1-文学虚构',
  created: '', updated: '2026-11-18', source: '', status: '', tags: [], aliases: [],
  body: '黑暗森林法则', source_ref: { path: '', sha: '', url: '' }, content_hash: 'h1', audio: true,
};
const manifest = { version: 'v1', generated_at: '2026-11-19T00:00:00Z', note_count: 1, audio_count: 1, source: 'github', repo: '', branch: '', note_path: '' };
const theme = {
  id: 't1', kind: 'theme' as const, slug: '人生哲学', title: '人生哲学', description: '关于人生意义',
  tags: [], updated: '', body: '', books: [], book_count: 23, linked_notes: 20,
  source_ref: { path: '', sha: '' }, content_hash: 't1',
};
const booklist = {
  ...theme, id: 'l1', kind: 'booklist' as const, title: '2026年度书单', description: '年度计划', book_count: 47,
  books: [{ name: '书A', author: '', note: '', note_slug: '', note_title: '', detail: '' }],
};
const listsManifest = { version: 'v2', theme_count: 1, booklist_count: 1, generated_at: '', source: '', note_path: '' };
const book = { id: 'b1', title: '朱光潜作品集', author: '朱光潜', format: 'epub', cover: '' };
// 首页从 index.json 取轻量笔记，再用 publishing/homepage.json 选精选内容。
const indexItem = { ...note, excerpt: '黑暗森林法则', source_path: '' };
const homepageConfig = {
  version: 1,
  featured_booklist_ids: ['l1'],
  featured_theme_ids: ['t1'],
  featured_book_ids: ['b1'],
};

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async (input: string) => {
    const url = String(input);
    const body = url.includes('books/aggregate.json') ? { books: [book] }
      : url.includes('publishing/homepage.json') ? homepageConfig
        : url.includes('lists/manifest.json') ? listsManifest
          : url.includes('lists/themes.json') ? [theme]
            : url.includes('lists/booklists.json') ? [booklist]
              : url.includes('notes/index.json') ? [indexItem]
                : url.includes('notes/manifest.json') ? manifest : [note];
    // 必须带 content-type：首页防御性检查会读它，缺 headers 会抛错导致永远停在「正在整理」。
    return {
      ok: true, status: 200,
      headers: { get: () => 'application/json' },
      json: async () => body,
    } as unknown as Response;
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear(); });

describe('内容门户首页', () => {
  it('展示真实数字、精选书单与主题，搜索指向统一检索', async () => {
    render(<MemoryRouter><ContentHomeView /></MemoryRouter>);
    expect(await screen.findByText(/1 篇读书笔记/)).toBeInTheDocument();
    expect(screen.getByText('人生哲学')).toBeInTheDocument();
    expect(screen.getByText('2026年度书单')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('搜索书名、作者、笔记或主题……')).toBeInTheDocument();
  });

  it('可听为 0 时统计行不出现「0 篇可听」（0 是个事实，但不该占位）', async () => {
    const quiet = { ...note, audio: false };
    vi.stubGlobal('fetch', vi.fn(async (input: string) => {
      const url = String(input);
      const body = url.includes('publishing/homepage-snapshot.json') ? null
        : url.includes('notes/index.json') ? [{ ...quiet, excerpt: '黑暗森林法则' }]
          : url.includes('lists/manifest.json') ? listsManifest
            : url.includes('lists/themes.json') ? []
              : url.includes('lists/booklists.json') ? []
                : url.includes('books/aggregate.json') ? { books: [] } : [];
      return body === null
        ? { ok: false, status: 404 } as unknown as Response
        : {
          ok: true, status: 200,
          headers: { get: () => 'application/json' },
          json: async () => body,
        } as unknown as Response;
    }));
    render(<MemoryRouter><ContentHomeView /></MemoryRouter>);
    expect(await screen.findByText(/1 篇读书笔记/)).toBeInTheDocument();
    expect(screen.queryByText(/可听/)).not.toBeInTheDocument();
  });
});

describe('统一书单中枢', () => {
  it('保留主题与书单两种类型，筛选只留书单', async () => {
    render(<MemoryRouter><BooklistsHubView /></MemoryRouter>);
    expect(await screen.findByText('人生哲学')).toBeInTheDocument();
    expect(screen.getByText('2026年度书单')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '书单' }));
    expect(screen.queryByText('人生哲学')).not.toBeInTheDocument();
    expect(screen.getByText('2026年度书单')).toBeInTheDocument();
  });

  it('接着读：本机真有进度才出现，带进度与直达链接', async () => {
    localStorage.setItem('uread:list-progress:l1', JSON.stringify(['书A']));
    render(<MemoryRouter><BooklistsHubView /></MemoryRouter>);
    expect(await screen.findByText('接着读')).toBeInTheDocument();
    // 网格卡片里也有同名链接，断言收敛到「接着读」区块内部。
    const section = screen.getByRole('region', { name: '接着读' });
    expect(section.querySelector('a')?.getAttribute('href')).toBe('/lists/l1');
    expect(screen.getByText('已读 1 / 1')).toBeInTheDocument();
  });

  it('没有本机进度时不渲染「接着读」区块（不编造）', async () => {
    render(<MemoryRouter><BooklistsHubView /></MemoryRouter>);
    await screen.findByText('人生哲学');
    expect(screen.queryByText('接着读')).not.toBeInTheDocument();
  });
});

describe('统一搜索', () => {
  it('结果按书籍/笔记/书单/主题分组，不混成一条流', async () => {
    render(<MemoryRouter initialEntries={['/find?q=三体']}><FindView /></MemoryRouter>);
    expect(await screen.findByRole('heading', { name: /读书笔记/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '三体' })).toBeInTheDocument();
  });

  it('类型筛选走 URL：带 type=note 进入只显示笔记，点击类型更新地址栏', async () => {
    render(
      <MemoryRouter initialEntries={['/find?q=三体&type=note']}>
        <FindView />
        <FindLocationProbe />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('heading', { name: /读书笔记/ })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /书籍（/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '书籍' }));
    // 书籍零命中 + type=book：空态要出现且能一键清除筛选，不能白屏。
    expect(await screen.findByRole('button', { name: '清除类型筛选' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('find-loc')).toHaveTextContent('type=book'));
  });

  it('笔记结果按相关性排序：标题命中排在正文命中之前', async () => {
    const titleHit = { ...note, slug: 'A__三体问题', title: '三体问题' };
    const bodyHit = { ...note, slug: 'B__林中散步', title: '林中散步', excerpt: '顺带提了一句三体' };
    vi.stubGlobal('fetch', vi.fn(async (input: string) => {
      const url = String(input);
      const body = url.includes('notes/index.json') ? [titleHit, bodyHit]
        : url.includes('lists/manifest.json') ? listsManifest
          : url.includes('lists/themes.json') ? []
            : url.includes('lists/booklists.json') ? []
              : url.includes('books/aggregate.json') ? { books: [] } : [];
      return {
        ok: true, status: 200,
        headers: { get: () => 'application/json' },
        json: async () => body,
      } as unknown as Response;
    }));
    render(<MemoryRouter initialEntries={['/find?q=三体']}><FindView /></MemoryRouter>);
    const section = await screen.findByRole('region', { name: '读书笔记' });
    const titles = [...section.querySelectorAll('a')].map((a) => a.textContent);
    expect(titles[0]).toContain('三体问题');
    expect(titles[1]).toContain('林中散步');
  });

  it('笔记结果带作者/分类上下文，读者能判断为什么命中', async () => {
    render(<MemoryRouter initialEntries={['/find?q=三体']}><FindView /></MemoryRouter>);
    expect(await screen.findByRole('heading', { name: /读书笔记/ })).toBeInTheDocument();
    expect(screen.getByText(/刘慈欣 · B1-文学虚构/)).toBeInTheDocument();
  });

  it('书籍结果作者缺失时不留「标题  · N 篇」的空档', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: string) => {
      const url = String(input);
      const body = url.includes('notes/index.json') ? []
        : url.includes('lists/manifest.json') ? listsManifest
          : url.includes('lists/themes.json') ? []
            : url.includes('lists/booklists.json') ? []
              : url.includes('books/aggregate.json') ? { books: [{ id: 'b1', title: '无主之书' }] } : [];
      return {
        ok: true, status: 200,
        headers: { get: () => 'application/json' },
        json: async () => body,
      } as unknown as Response;
    }));
    render(<MemoryRouter initialEntries={['/find?q=无主']}><FindView /></MemoryRouter>);
    const link = await screen.findByRole('link', { name: /无主之书/ });
    expect(link.textContent).not.toContain('·');
    expect(link.textContent).toContain('0 篇笔记');
  });
});

/** 地址栏探针：断言搜索状态真的写进了 URL（可分享、可前进后退）。 */
function FindLocationProbe() {
  const location = useLocation();
  return <span data-testid="find-loc">{location.search}</span>;
}
