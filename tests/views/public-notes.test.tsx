/**
 * 公开笔记的页面层测试：渲染真实组件，断言「浏览 / 听 / 未生成 / wikilink」四种可见结果。
 * fetch 被打桩，但返回形状与 sync-notes.mjs 的产物一致。
 */
// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { filterNotes, resetSearchTextCache } from '../../src/data/publicNotes';
import PublicNoteDetailView from '../../src/views/PublicNoteDetailView';
import PublicNotesView from '../../src/views/PublicNotesView';

const noteA = {
  slug: 'B1-文学虚构__《三体》-刘慈欣',
  note_id: 'n-000000000000000a',
  title: '三体（全集）-刘慈欣',
  author: '刘慈欣',
  category: 'B1-文学虚构',
  created: '2022-08-09',
  updated: '2026-07-17',
  source: '微信读书',
  status: '已读',
  tags: ['类型/读书笔记'],
  aliases: ['《三体》', '三体'],
  body: '# 三体\n\n## 概述\n\n黑暗森林法则见 [[《三体》-刘慈欣|三体]]，另有 [[不存在的笔记]]。',
  source_ref: { path: 'B1-文学虚构/《三体》-刘慈欣.md', sha: 'abcdef123456', url: 'https://example.invalid/note.md' },
  content_hash: 'hash-aaaa',
  audio: true,
};
const noteB = {
  ...noteA,
  slug: 'B3-认知成长__思考的快与慢',
  note_id: 'n-000000000000000b',
  title: '思考的快与慢',
  author: '卡尼曼',
  category: 'B3-认知成长',
  aliases: [],
  body: '只有正文，没有音频。',
  content_hash: 'hash-bbbb',
  audio: false,
};
const noteC = {
  ...noteB,
  slug: 'B1-文学虚构__《活着》-余华',
  note_id: 'n-000000000000000c',
  title: '活着-余华',
  author: '余华',
  category: 'B1-文学虚构',
  body: '人是为活着本身而活着的。',
  content_hash: 'hash-cccc',
  audio: false,
};
const idMap = {
  version: 1,
  note_count: 2,
  by_slug: { [noteA.slug]: noteA.note_id, [noteB.slug]: noteB.note_id, [noteC.slug]: noteC.note_id },
  by_id: { [noteA.note_id]: noteA.slug, [noteB.note_id]: noteB.slug, [noteC.note_id]: noteC.slug },
  hashes: { [noteA.note_id]: noteA.content_hash, [noteB.note_id]: noteB.content_hash, [noteC.note_id]: noteC.content_hash },
  renamed: [],
};
const manifest = {
  version: 'v1',
  generated_at: '2026-11-18T00:00:00.000Z',
  note_count: 3,
  audio_count: 1,
  source: 'github',
  repo: 'zhubao315/obsidian-vault',
  branch: 'main',
  note_path: '07-SOURCES/71-书籍',
};
const listsManifest = {
  version: 'v1',
  theme_count: 1,
  booklist_count: 1,
  generated_at: '2026-12-01T00:00:00.000Z',
  source: 'github',
  repo: 'zhubao315/obsidian-vault',
  branch: 'main',
  note_path: '06-SYNTHESIS',
};
const booklistA = {
  id: 'bl-1',
  kind: 'booklist',
  slug: 'bl-1',
  title: '科幻入门',
  description: '',
  tags: [],
  updated: '2026-12-01',
  body: '',
  books: [{
    name: '三体', author: '刘慈欣', note: 'n', note_slug: noteA.slug, note_id: noteA.note_id,
    note_title: noteA.title, detail: '',
  }],
  book_count: 1,
  linked_notes: 1,
  source_ref: { path: 'p', sha: 's' },
  content_hash: 'h',
};
const themeA = { ...booklistA, id: 'th-1', kind: 'theme', title: '文学虚构', books: [], book_count: 0, linked_notes: 0 };

beforeEach(() => {
  // 全文索引有模块级缓存：每个用例从干净缓存开始，避免跨用例串扰。
  resetSearchTextCache();
  vi.stubGlobal('fetch', vi.fn(async (input: string) => {
    const url = String(input);
    const body = url.includes('backlinks.json') ? { version: 'v1', links: { [noteA.slug]: [noteC.slug] } }
      : url.includes('id-map.json') ? idMap
      : url.includes('slugs.json')
      ? { [noteA.slug]: noteA.content_hash, [noteB.slug]: noteB.content_hash }
      : url.includes('/detail/hash-aaaa.json') ? noteA
        : url.includes('/detail/hash-bbbb.json') ? noteB
          : url.includes('/detail/hash-cccc.json') ? noteC
            : url.includes('index.json')
              ? [noteA, noteB, noteC].map((n) => ({ ...n, excerpt: n.body.slice(0, 60), source_path: n.source_ref.path }))
            : url.includes('note-covers.json')
              ? { covers: { [noteA.slug]: '/uRead/media/books/aaaaaaaa.jpg' } }
              : url.includes('search-text.json')
                ? { entries: { [noteA.slug]: '黑暗森林的秘密藏在蓝色空间里' } }
                : url.includes('lists/manifest.json') ? listsManifest
                  : url.includes('lists/themes.json') ? [themeA]
                    : url.includes('lists/booklists.json') ? [booklistA]
                    : url.includes('manifest.json') ? manifest : [noteA, noteB];
    return { ok: true, status: 200, json: async () => body } as Response;
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('公开笔记列表', () => {
  it('列出标题、分类和可听标记，并显示同步版本', async () => {
    render(<MemoryRouter><PublicNotesView /></MemoryRouter>);
    expect(await screen.findByText('三体（全集）-刘慈欣')).toBeInTheDocument();
    expect(screen.getByText(/共 3 篇/)).toBeInTheDocument();
    expect(screen.getByText(/1 篇可听/)).toBeInTheDocument();
    expect(screen.getByText('刘慈欣 · B1-文学虚构 · 可听')).toBeInTheDocument();
    expect(screen.getByText('思考的快与慢')).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText('搜索标题、标签或全文'), { target: { value: '三体' } });
    expect(document.querySelector('mark')?.textContent).toBe('三体');
  });

  it('有封面的笔记在列表里显示缩略图，没封面的不放假图', async () => {
    render(<MemoryRouter><PublicNotesView /></MemoryRouter>);
    await screen.findByText('三体（全集）-刘慈欣');

    const images = [...document.querySelectorAll('li img')];
    expect(images).toHaveLength(1);
    expect(images[0].getAttribute('src')).toBe('/uRead/media/books/aaaaaaaa.jpg');
    expect(images[0].getAttribute('loading')).toBe('lazy');
  });

  it('可听为 0 时头部不显示「0 篇可听」', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: string) => {
      const url = String(input);
      const quiet = { ...noteA, audio: false };
      const body = url.includes('manifest.json') ? { ...manifest, audio_count: 0 }
        : url.includes('index.json') ? [quiet] : [];
      return { ok: true, status: 200, json: async () => body } as Response;
    }));
    render(<MemoryRouter><PublicNotesView /></MemoryRouter>);
    const header = await screen.findByText(/共 3 篇/);
    expect(header.textContent).not.toContain('可听');
    expect(screen.queryByText(/可听/)).not.toBeInTheDocument();
  });

  it('生成时间只显示日期——原始 ISO 串在移动端要占三行', async () => {
    render(<MemoryRouter><PublicNotesView /></MemoryRouter>);
    const header = await screen.findByText(/生成于 2026-11-18/);
    expect(header.textContent).not.toContain('T00:00:00');
  });

  it('空分类的脏数据不渲染成裸「（1）」筛选按钮，笔记本身仍可见', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: string) => {
      const url = String(input);
      const orphan = { ...noteB, slug: 'README', title: 'README', note_id: 'n-9b6daa0b26e054b2', category: '' };
      const body = url.includes('index.json') ? [orphan, noteA] : [];
      return { ok: true, status: 200, json: async () => body } as Response;
    }));
    render(<MemoryRouter><PublicNotesView /></MemoryRouter>);
    await screen.findByText('三体（全集）-刘慈欣');
    // 不出现文本恰好是「（1）」的按钮；空分类笔记照常列在「全部分类」下。
    const chips = [...document.querySelectorAll('button')].map((b) => b.textContent);
    expect(chips).not.toContain('（1）');
    expect(screen.getByText('README')).toBeInTheDocument();
  });

  it('聚焦搜索框即预取全文索引，URL 带清单版本（重复访客可命中缓存）', async () => {
    render(<MemoryRouter><PublicNotesView /></MemoryRouter>);
    await screen.findByText('三体（全集）-刘慈欣');
    fireEvent.focus(screen.getByPlaceholderText('搜索标题、标签或全文'));
    await waitFor(() => {
      const calls = vi.mocked(fetch).mock.calls.map(([input]) => String(input));
      expect(calls.some((url) => url.includes('search-text.json?v=v1'))).toBe(true);
    });
  });

  it('全文索引到位后，正文深处的词能命中（聚焦预取 → 输入即有全文）', async () => {
    render(<MemoryRouter><PublicNotesView /></MemoryRouter>);
    const input = await screen.findByPlaceholderText('搜索标题、标签或全文');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '蓝色空间' } });
    // 「蓝色空间」只在 search-text 的正文深处：命中三体，其余被滤掉。
    await waitFor(() => expect(screen.queryByText('思考的快与慢')).not.toBeInTheDocument());
    expect(screen.getByText('三体（全集）-刘慈欣')).toBeInTheDocument();
  });
});

describe('公开笔记详情', () => {
  const renderDetail = (slug: string) => render(
    <MemoryRouter initialEntries={[`/read/${slug}`]}>
      <Routes>
        <Route path="/read/:slug" element={<PublicNoteDetailView />} />
      </Routes>
    </MemoryRouter>,
  );

  it('有音频时给出播放器，地址来自内容哈希', async () => {
    renderDetail(noteA.slug);
    expect(await screen.findByText('三体（全集）-刘慈欣')).toBeInTheDocument();
    const audio = document.querySelector('audio');
    expect(audio).not.toBeNull();
    expect(audio?.getAttribute('src')).toBe('/uRead/audio/hash-aaaa.wav');
    fireEvent.click(screen.getByRole('button', { name: '1.5×' }));
    expect(audio?.playbackRate).toBe(1.5);
    localStorage.setItem('uread:audio:hash-aaaa', '42');
    fireEvent.loadedMetadata(audio!);
    expect(audio?.currentTime).toBe(42);
  });

  it('没有 WAV 时也提供设备语音朗读，不放假播放器', async () => {
    renderDetail(noteB.slug);
    expect(await screen.findByText('思考的快与慢')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '收听' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '复制笔记链接' })).toBeInTheDocument();
    expect(document.querySelector('audio')).toBeNull();
  });

  it('a11y：阅读工具栏可及名称包含可见文字，段落标题 h1→h2 不跳级', async () => {
    renderDetail(noteA.slug);
    expect(await screen.findByRole('button', { name: 'A− 缩小字号' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'A+ 放大字号' })).toBeInTheDocument();
    // 行距按钮的可见文字「行距 x.x」必须出现在可及名称里（axe label-content-name-mismatch）。
    const lineHeight = screen.getByRole('button', { name: /^行距 [\d.]+，点击切换$/ });
    expect(lineHeight).toHaveTextContent(/^行距 [\d.]+$/);
    // 段落标题直接挂在 h1 标题下：必须是 h2，不能 h1→h3 跳级（axe heading-order）。
    await waitFor(() => expect(document.querySelector('.note-section-heading')).not.toBeNull());
    expect(document.querySelector('.note-section-heading')?.tagName).toBe('H2');
  });

  it('已发布的 wikilink 可点，未发布的只显示文字', async () => {
    renderDetail(noteA.slug);
    await waitFor(() => expect(document.querySelector('article')).not.toBeNull());
    const article = document.querySelector('article');
    const linked = [...(article?.querySelectorAll('a') ?? [])].find((a) => a.textContent === '三体' && a.getAttribute('href')?.startsWith('/read/'));
    expect(linked).toBeDefined();
    // 双链优先指向永久 ID；映射缺失才退回 slug。
    expect(linked?.getAttribute('href')).toBe(`/read/${noteA.note_id}`);
    expect(screen.getByText('不存在的笔记').tagName).toBe('SPAN');
    expect(screen.getByRole('navigation', { name: '本篇目录' })).toBeInTheDocument();
  });

  it('旧中文 slug 地址加载后 Replace 到永久 /read/n-xxx', async () => {
    render(
      <MemoryRouter initialEntries={[`/read/${encodeURIComponent(noteA.slug)}`]}>
        <Routes>
          <Route path="/read/:slug" element={<><LocationProbe /><PublicNoteDetailView /></>} />
        </Routes>
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(`/read/${noteA.note_id}`));
  });

  it('标题区显示阅读时长估算，正文末尾给出同类上/下篇', async () => {
    renderDetail(noteA.slug);
    expect(await screen.findByText(/约 \d+ 分钟/)).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: '同类笔记' });
    const next = [...nav.querySelectorAll('a')].find((a) => a.textContent?.includes('活着'));
    expect(next).toBeDefined();
    expect(next?.getAttribute('href')).toBe(`/read/${noteC.note_id}`);
  });

  it('详情页提供「导出 Markdown」，列表页提供档案导出', async () => {
    renderDetail(noteA.slug);
    expect(await screen.findByRole('button', { name: '导出 Markdown' })).toBeInTheDocument();
    cleanup();
    render(<MemoryRouter><PublicNotesView /></MemoryRouter>);
    expect(await screen.findByRole('button', { name: '导出 CSV' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '导出全量 JSON' })).toBeInTheDocument();
  });

  it('显示反向链接：被哪些笔记引用', async () => {
    renderDetail(noteA.slug);
    expect(await screen.findByText('被 1 篇笔记引用')).toBeInTheDocument();
    // 相关阅读区也可能列出同一本（同分类），只断言反链区里的链接指向永久 ID。
    const section = screen.getByRole('region', { name: '被 1 篇笔记引用' })
      ?? document.querySelector('[aria-labelledby="backlinks-title"]')?.parentElement;
    const links = [...(section?.querySelectorAll('a') ?? [])];
    expect(links.some((a) => a.getAttribute('href') === `/read/${noteC.note_id}`)).toBe(true);
  });

  it('收录反查：出现在书单里的笔记显示「这篇笔记收录于」，未被收录的不显示', async () => {
    renderDetail(noteA.slug);
    expect(await screen.findByText('这篇笔记收录于')).toBeInTheDocument();
    const link = screen.getByRole('link', { name: '书单 · 科幻入门' });
    expect(link.getAttribute('href')).toBe('/lists/bl-1');

    cleanup();
    renderDetail(noteB.slug);
    await screen.findByText('思考的快与慢');
    expect(screen.queryByText('这篇笔记收录于')).not.toBeInTheDocument();
  });

  it('永久 ID 地址直接渲染，不再跳转', async () => {
    render(
      <MemoryRouter initialEntries={[`/read/${noteA.note_id}`]}>
        <Routes>
          <Route path="/read/:slug" element={<PublicNoteDetailView />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByText('三体（全集）-刘慈欣')).toBeInTheDocument();
  });
});

/** 路由探针：断言 MemoryRouter 当前地址（replace 跳转后旧地址消失）。 */
const LocationProbe: React.FC = () => {
  const location = useLocation();
  return <p data-testid="location">{location.pathname}</p>;
};

describe('filterNotes：全文索引接入', () => {
  const note = { slug: 'B1/x', title: '标题', author: '', aliases: [], tags: [], body: '摘要兜底' } as never;

  it('没有全文索引时用已有字段兜底，不报错', () => {
    expect(filterNotes([note], '标题')).toHaveLength(1);
    expect(filterNotes([note], '黑暗森林')).toHaveLength(0);
  });

  it('全文索引到位后能命中正文深处的词', () => {
    const searchText = { 'B1/x': '开头简介。'.repeat(50) + '黑暗森林法则藏在这里。' };
    expect(filterNotes([note], '黑暗森林', searchText)).toHaveLength(1);
    expect(filterNotes([note], '黑暗森林')).toHaveLength(0);
  });

  it('空格分词取 AND', () => {
    const searchText = { 'B1/x': '黑暗森林 法则' };
    expect(filterNotes([note], '黑暗 法则', searchText)).toHaveLength(1);
    expect(filterNotes([note], '黑暗 宇宙', searchText)).toHaveLength(0);
  });
});
