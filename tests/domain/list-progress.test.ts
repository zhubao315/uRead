// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';

import { loadReadBooks, progressLabel, toggleReadBook } from '../../src/domain/listProgress';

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
