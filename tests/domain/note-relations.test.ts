import { describe, expect, it } from 'vitest';
import { relatedNotes, type RelatedCandidate } from '../../src/domain/note-relations';

const note = (slug: string, title: string, category: string, tags: string[]): RelatedCandidate =>
  ({ slug, title, category, tags });

// 贴近生产的池子：先垫一批只带元标签的笔记，让「元标签」真的成为元标签（>50%）。
const filler = (n: number) =>
  Array.from({ length: n }, (_, i) => note(`f${i}`, `垫场${i}`, `B${(i % 3) + 9}`, ['类型/读书笔记']));

describe('相关阅读规则关联', () => {
  it('元标签（超过一半笔记都有）不进理由，稀有标签才是证据', () => {
    const current = note('a', '当前', 'B1-文学虚构', ['类型/读书笔记', '维度/文学', '黑暗森林']);
    const pool = [
      // 只共享元标签 + 同分类：理由退回「同分类」，不再刷「共享标签：类型/读书笔记」。
      note('b', '只同分类', 'B1-文学虚构', ['类型/读书笔记']),
      // 共享稀有标签：强证据，排在同分类之前。
      note('c', '共享稀有标签', 'B2-科幻', ['类型/读书笔记', '黑暗森林']),
      ...filler(6),
    ];
    const result = relatedNotes(current, pool, 5);
    expect(result.map((r) => r.slug)).toEqual(['c', 'b']);
    expect(result[0].reason).toBe('共享标签：黑暗森林');
    expect(result[1].reason).toBe('同分类：B1-文学虚构');
    // 任何理由都不该再出现元标签「类型/读书笔记」。
    expect(result.every((r) => !r.reason.includes('类型/读书笔记'))).toBe(true);
  });

  it('理由按稀有度排序：独享标签优先，弱共享靠后', () => {
    const current = note('x', '当前', 'B1', ['类型/读书笔记', '冷门标签']);
    const pool = [
      note('common', '共享高频', 'B1', ['类型/读书笔记']),
      note('rare', '共享冷门', 'B1', ['类型/读书笔记', '冷门标签']),
      ...filler(6),
    ];
    const result = relatedNotes(current, pool, 5);
    expect(result.map((r) => r.slug)).toEqual(['rare', 'common']);
    expect(result[0].reason).toBe('共享标签：冷门标签');
    expect(result[1].reason).toBe('同分类：B1');
  });

  it('小池子里全员共享唯一标签时，该标签按元标签剔除，只剩分类证据', () => {
    const current = note('a', '当前', 'B1', ['唯一标签']);
    const pool = [note('b', '同类', 'B1', ['唯一标签']), note('c', '异类', 'B2', ['唯一标签'])];
    const result = relatedNotes(current, pool, 5);
    expect(result.map((r) => r.slug)).toEqual(['b']);
    expect(result[0].reason).toBe('同分类：B1');
    expect(result.find((r) => r.slug === 'c')).toBeUndefined();
  });

  it('无分类、无有意义共享标签时返回空数组——不编造「可能喜欢」', () => {
    const current = note('a', '当前', '', ['alpha']);
    const pool = [note('b', '别的', '', ['beta']), ...filler(2)];
    expect(relatedNotes(current, pool)).toEqual([]);
  });

  it('排除自身，大小写不敏感匹配', () => {
    const current = note('a', '当前', '', ['SciFi']);
    // 池子含自身副本 + 2 篇垫场：scifi 文档频率 3/6，恰好压在阈值内，仍是有效标签。
    const pool = [note('a', '自己', '', ['scifi']), note('b', '他人', '', ['SCIFI']), ...filler(4)];
    const result = relatedNotes(current, pool);
    expect(result.map((r) => r.slug)).toEqual(['b']);
  });
});
