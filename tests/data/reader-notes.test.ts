/** 书内搜索与标记的纯规则：脏数据容错、去重、摘录归一化。 */
// @vitest-environment node
import { describe, expect, it } from 'vitest';

import {
  addHighlight, excerptParts, highlightKey, normalizeSearchResults,
  parseHighlights, removeHighlight, serializeHighlights,
} from '../../book-library/js/reader-notes.js';

const cfi = (n: number) => `epubcfi(/6/4[chap${n}]!/4/2/2:0)`;

describe('标记存储规则', () => {
  it('每本书一个键', () => {
    expect(highlightKey('abc')).toBe('uread:highlights:abc');
  });

  it('坏 JSON、非数组、坏 CFI 一律丢弃，不打断阅读', () => {
    expect(parseHighlights('not json')).toEqual([]);
    expect(parseHighlights('{"a":1}')).toEqual([]);
    expect(parseHighlights(JSON.stringify([{ cfi: 'http://x' }, { cfi: cfi(1), text: '好句子' }])))
      .toEqual([{ cfi: cfi(1), text: '好句子', createdAt: '' }]);
  });

  it('序列化去重并补时间戳；非法 CFI 不写入', () => {
    const raw = serializeHighlights([
      { cfi: cfi(1), text: 'a' },
      { cfi: cfi(1), text: '重复' },
      { cfi: 'bad', text: 'x' },
    ]);
    const list = JSON.parse(raw);
    expect(list).toHaveLength(1);
    expect(list[0].cfi).toBe(cfi(1));
    expect(list[0].createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('新增同 CFI 覆盖旧条目，最新在前；删除按 CFI', () => {
    type Saved = { cfi: string; text: string; createdAt: string };
    let list: Saved[] = addHighlight([], { cfi: cfi(1), text: '旧' });
    list = addHighlight(list, { cfi: cfi(2), text: '二' });
    list = addHighlight(list, { cfi: cfi(1), text: '新' });
    expect(list.map((item) => item.text)).toEqual(['新', '二']);
    expect((removeHighlight(list, cfi(1)) as Saved[]).map((item) => item.text)).toEqual(['二']);
  });
});

describe('搜索结果规则', () => {
  it('只收可跳转的 CFI，按剩余额度截断，摘录压成单行', () => {
    const items = normalizeSearchResults([
      { cfi: cfi(1), excerpt: '第一行\n  第二行' },
      { cfi: 'no-cfi', excerpt: '坏' },
      { cfi: cfi(2), excerpt: '二' },
    ], 1);
    expect(items).toEqual([{ cfi: cfi(1), excerpt: '第一行 第二行' }]);
    expect(normalizeSearchResults([{ cfi: cfi(1) }], 0)).toEqual([]);
  });

  it('foliate 的 {pre,match,post} 摘录拼成完整上下文，不变成 [object Object]', () => {
    const items = normalizeSearchResults([
      { cfi: cfi(1), excerpt: { pre: '上文…', match: '命中词', post: '…下文' } },
    ]);
    expect(items).toEqual([{ cfi: cfi(1), excerpt: '上文…命中词…下文' }]);
  });

  it('摘录按查询词切分并标记命中处（大小写不敏感）', () => {
    expect(excerptParts('Hello hello', 'hello')).toEqual([
      { text: 'Hello', hit: true },
      { text: ' ', hit: false },
      { text: 'hello', hit: true },
    ]);
    expect(excerptParts('没有命中', 'abc')).toEqual([{ text: '没有命中', hit: false }]);
    expect(excerptParts('', 'abc')).toEqual([]);
  });
});
