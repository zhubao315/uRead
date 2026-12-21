import { describe, expect, it } from 'vitest';

import {
  buildLlmsTxt,
  LLMS_BOOK_LIMIT,
  LLMS_NOTE_LIMIT,
} from '../../scripts/llms-txt-lib.mjs';

const SITE = 'https://example.test/uRead/';
const note = (partial: Record<string, unknown>, index: number) => ({
  slug: `分类__书名${index}`,
  note_id: `n-00000000000000${String(index).padStart(2, '0')}`,
  title: `书名${index}`,
  author: '作者',
  category: '分类',
  updated: `2026-12-${String(index).padStart(2, '0')}`,
  excerpt: `摘录${index}`,
  ...partial,
});

describe('llms.txt：AI 阅读器策展索引', () => {
  it('结构符合 llmstxt 草案：H1 + 引用摘要 + 分组链接', () => {
    const text = buildLlmsTxt({
      site: SITE,
      notes: [note({}, 1)],
      themes: [{ id: 't1', title: '人生哲学', description: '关于意义', book_count: 3 }],
      lists: [{ id: 'l1', title: '年度书单', book_count: 5 }],
      books: [{ id: 'b1', title: '某书', author: '某人', note_count: 2 }],
    });
    expect(text.startsWith('# uRead\n')).toBe(true);
    expect(text).toContain('> 个人阅读档案');
    expect(text).toContain('## 最新读书笔记');
    expect(text).toContain('## 主题阅读');
    expect(text).toContain('## 书单');
    expect(text).toContain('## 书籍档案');
    expect(text.endsWith('\n')).toBe(true);
  });

  it('笔记按更新时间倒序，只收前 N 条；链接用永久 note_id', () => {
    // 共 LLMS_NOTE_LIMIT + 20 条，updated 随编号递增；最新的编号最大、应排在最前。
    const total = LLMS_NOTE_LIMIT + 20;
    const notes = Array.from({ length: total }, (_, i) => note({}, i + 1));
    const text = buildLlmsTxt({ site: SITE, notes });
    // 最新（编号 total）在前，收录边界（编号 21）在后。
    expect(text.indexOf(`书名${total}`)).toBeLessThan(text.indexOf('书名21]'));
    // 恰好收前 N 条，最旧的尾巴不收。
    const collected = (text.match(/## 最新读书笔记[\s\S]*?(?=\n## |$)/)?.[0] ?? '').match(/- \[/g)?.length ?? 0;
    expect(collected).toBe(LLMS_NOTE_LIMIT);
    expect(text).not.toContain('书名1]');
    expect(text).toContain(`](${SITE}read/n-00000000000000${String(LLMS_NOTE_LIMIT).padStart(2, '0')}/)`);
  });

  it('旧产物没有 note_id 时退回编码 slug，不产出坏链接', () => {
    const text = buildLlmsTxt({ site: SITE, notes: [note({ note_id: undefined, slug: '分类/特殊 名' }, 1)] });
    expect(text).toContain(`read/${encodeURIComponent('分类/特殊 名')}/`);
  });

  it('标题/摘录里的方括号被清理，不破坏 markdown 链接', () => {
    const text = buildLlmsTxt({
      site: SITE,
      notes: [note({ title: '[评审]的书', excerpt: '含 [方括号] 的摘录' }, 1)],
    });
    expect(text).toContain('[评审的书]');
    expect(text).not.toContain('[方括号]');
  });

  it('书籍按笔记数策展取前 N，零笔记的书不霸榜', () => {
    const books = [
      { id: 'zero', title: '零笔记的书', note_count: 0 },
      ...Array.from({ length: LLMS_BOOK_LIMIT + 5 }, (_, i) => ({ id: `b${i}`, title: `书${i}`, note_count: i + 1 })),
    ];
    const text = buildLlmsTxt({ site: SITE, books });
    expect(text).not.toContain('零笔记的书');
    const collected = (text.match(/## 书籍档案[\s\S]*/)?.[0] ?? '').match(/- \[/g)?.length ?? 0;
    expect(collected).toBe(LLMS_BOOK_LIMIT);
  });

  it('空输入不崩：仍产出合法的头部与入口', () => {
    const text = buildLlmsTxt({ site: SITE });
    expect(text.startsWith('# uRead\n')).toBe(true);
    expect(text).toContain(`${SITE}read/`);
    expect(text).not.toContain('## 最新读书笔记');
  });
});
