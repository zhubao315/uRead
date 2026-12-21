import { describe, expect, it } from 'vitest';

import { FIELD_WEIGHTS, fieldScore, type RankedFields } from '../../src/domain/searchRank';

const fields = (partial: Partial<RankedFields>): RankedFields => ({
  title: '', author: '', tags: '', body: '',
  ...partial,
});

describe('fieldScore：搜索相关性打分', () => {
  it('标题命中权重最高，作者次之，标签与摘录最低', () => {
    const byTitle = fieldScore(fields({ title: '三体' }), ['三体']);
    const byAuthor = fieldScore(fields({ author: '刘慈欣' }), ['刘慈欣']);
    const byBody = fieldScore(fields({ body: '三体' }), ['三体']);
    expect(byTitle).toBeGreaterThan(byAuthor);
    expect(byAuthor).toBeGreaterThan(byBody);
    expect(byBody).toBe(FIELD_WEIGHTS.body);
  });

  it('多字段同时命中时权重累加', () => {
    const both = fieldScore(fields({ title: '三体', author: '三体' }), ['三体']);
    expect(both).toBe(FIELD_WEIGHTS.title + FIELD_WEIGHTS.author);
  });

  it('多词各算各的：只在部分字段出现的词不放大分数', () => {
    const score = fieldScore(fields({ title: '黑暗森林', body: '法则' }), ['黑暗森林', '法则']);
    expect(score).toBe(FIELD_WEIGHTS.title + FIELD_WEIGHTS.body);
  });

  it('零命中得零分，不产生负数或 NaN', () => {
    expect(fieldScore(fields({ title: '三体' }), ['无关'])).toBe(0);
    expect(fieldScore(fields({}), [])).toBe(0);
  });
});
