// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';

import { inProgressLists, loadReadBooks, progressLabel, toggleReadBook } from '../../src/domain/listProgress';

afterEach(() => {
  localStorage.clear();
});

describe('书单阅读进度', () => {
  it('新书单为空列表', () => {
    expect(loadReadBooks('abc123')).toEqual([]);
  });

  it('切换已读：加入再移除，顺序保持', () => {
    let state = toggleReadBook('abc123', '《三体》');
    expect(state).toEqual(['《三体》']);
    state = toggleReadBook('abc123', '《活着》');
    expect(state).toEqual(['《三体》', '《活着》']);
    state = toggleReadBook('abc123', '《三体》');
    expect(state).toEqual(['《活着》']);
    expect(loadReadBooks('abc123')).toEqual(['《活着》']);
  });

  it('不同书单互不干扰', () => {
    toggleReadBook('list-a', '书1');
    expect(loadReadBooks('list-b')).toEqual([]);
  });

  it('存储被写坏时当空处理，不抛错', () => {
    localStorage.setItem('uread:list-progress:bad', '{坏数据');
    expect(loadReadBooks('bad')).toEqual([]);
    localStorage.setItem('uread:list-progress:bad2', '{"不是": "数组"}');
    expect(loadReadBooks('bad2')).toEqual([]);
  });

  it('进度文案不除零', () => {
    expect(progressLabel(3, 10)).toBe('已读 3 / 10');
    expect(progressLabel(0, 0)).toBe('暂无书目');
  });
});

describe('inProgressLists：中枢「接着读」反查', () => {
  const sciFi = { id: 'bl-1', kind: 'booklist' as const, title: '科幻入门', books: [{ name: '三体' }, { name: '沙丘' }, { name: '基地' }] };
  const life = { id: 'bl-2', kind: 'booklist' as const, title: '生活随笔', books: [{ name: '活着' }] };
  const theme = { id: 'th-1', kind: 'theme' as const, title: '文学虚构', books: [{ name: '围城' }, { name: '边城' }] };

  it('零进度的清单不入列，有进度的按已读比例降序', () => {
    toggleReadBook('bl-1', '三体');
    toggleReadBook('bl-1', '沙丘');
    toggleReadBook('th-1', '围城');
    const result = inProgressLists([life, sciFi, theme]);
    expect(result.map((item) => item.id)).toEqual(['bl-1', 'th-1']);
    expect(result[0]).toEqual({ id: 'bl-1', kind: 'booklist', title: '科幻入门', readCount: 2, totalCount: 3 });
  });

  it('书改名/移除后旧勾选不虚增分子：只剩已消失的书名时不入列', () => {
    toggleReadBook('bl-2', '某本已下架的书');
    expect(inProgressLists([life])).toEqual([]);
  });

  it('全部无进度时返回空数组（没有就不显示，不编造）', () => {
    expect(inProgressLists([sciFi, life, theme])).toEqual([]);
  });
});
