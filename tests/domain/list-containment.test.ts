import { describe, expect, it } from 'vitest';

import { containingLists } from '../../src/domain/list-containment';
import type { PublicList } from '../../src/data/publicLists';

const list = (partial: Partial<PublicList>): PublicList => ({
  id: 'l1',
  kind: 'booklist',
  slug: 's1',
  title: '示例书单',
  description: '',
  tags: [],
  updated: '2026-12-01',
  body: '',
  books: [],
  book_count: 0,
  linked_notes: 0,
  source_ref: { path: 'p', sha: 's' },
  content_hash: 'h',
  ...partial,
});

const booklists = [
  list({
    id: 'bl-1',
    title: '科幻入门',
    books: [
      { name: '三体', author: '刘慈欣', note: 'n', note_slug: 'B1__三体', note_id: 'n-aaa', note_title: '三体', detail: '' },
      { name: '沙丘', author: '赫伯特', note: 'n', note_slug: 'B1__沙丘', note_id: 'n-bbb', note_title: '沙丘', detail: '' },
    ],
  }),
];
const themes = [
  list({
    id: 'th-1',
    kind: 'theme',
    title: '文学虚构',
    books: [
      { name: '活着', author: '余华', note: 'n', note_slug: 'B1__活着', note_title: '活着', detail: '' },
    ],
  }),
];
const lists = { themes, booklists };

describe('containingLists：笔记被哪些书单/主题收录', () => {
  it('note_id 命中即收录，书单在前主题在后', () => {
    const result = containingLists({ slug: '旧slug', note_id: 'n-aaa' }, lists);
    expect(result).toEqual([
      { id: 'bl-1', kind: 'booklist', title: '科幻入门' },
    ]);
  });

  it('旧产物没有 note_id 时退回 slug 匹配（主题收录）', () => {
    const result = containingLists({ slug: 'B1__活着' }, lists);
    expect(result).toEqual([
      { id: 'th-1', kind: 'theme', title: '文学虚构' },
    ]);
  });

  it('同时命中书单与主题时两类都返回', () => {
    const result = containingLists(
      { slug: 'B1__三体', note_id: 'n-aaa' },
      { themes: [list({ id: 'th-2', kind: 'theme', books: booklists[0].books })], booklists },
    );
    expect(result.map((item) => item.id)).toEqual(['bl-1', 'th-2']);
  });

  it('没被任何清单收录就返回空，不做模糊匹配', () => {
    expect(containingLists({ slug: 'B9__无关笔记', note_id: 'n-zzz' }, lists)).toEqual([]);
  });

  it('脏数据防御：books 缺失的条目跳过，不炸页面', () => {
    const broken = { themes: [], booklists: [list({ id: 'bl-x', books: undefined as unknown as PublicList['books'] })] };
    expect(containingLists({ slug: 'B1__三体', note_id: 'n-aaa' }, broken)).toEqual([]);
  });
});
