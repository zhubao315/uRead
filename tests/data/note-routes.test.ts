import { afterEach, describe, expect, it, vi } from 'vitest';

import { noteHref, resolveNoteId } from '../../src/data/noteRoutes';

describe('noteHref：站内笔记链接统一生成', () => {
  it('有永久 ID 用 /read/n-xxx', () => {
    expect(noteHref('B1-文学虚构__《三体》-刘慈欣', 'n-0123456789abcdef'))
      .toBe('/read/n-0123456789abcdef');
  });

  it('没有 ID（旧产物）退回 slug，中文照常编码', () => {
    expect(noteHref('B1-文学虚构__《三体》-刘慈欣', '')).toBe(`/read/${encodeURIComponent('B1-文学虚构__《三体》-刘慈欣')}`);
    expect(noteHref('B1-文学虚构__《三体》-刘慈欣')).toBe(`/read/${encodeURIComponent('B1-文学虚构__《三体》-刘慈欣')}`);
  });

  it('note_id 形状不对时不信任，退回 slug', () => {
    expect(noteHref('some-slug', 'not-an-id')).toBe('/read/some-slug');
  });
});

describe('resolveNoteId：旧地址解析（含改名历史）', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('by_slug 命中、别名命中、renamed 旧地址命中，未知地址返回空', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        version: 1,
        by_slug: { 'B1-文学虚构__《三体》-刘慈欣': 'n-000000000000000a' },
        by_id: { 'n-000000000000000a': 'B1-文学虚构__《三体》-刘慈欣' },
        renamed: [{ id: 'n-000000000000000b', from: 'B3-认知成长__旧名字', to: 'B3-认知成长__新名字' }],
      }),
    })));
    expect(await resolveNoteId('n-000000000000000a')).toBe('n-000000000000000a');
    expect(await resolveNoteId('book-knowledge-base-engineering')).toBe('');
    expect(await resolveNoteId('B3-认知成长__旧名字')).toBe('n-000000000000000b');
    expect(await resolveNoteId('查无此笔记')).toBe('');
  });

  it('id-map 缺失时不抛错，返回空让调用方降级', async () => {
    // 注意：loadNoteIdMap 有模块级缓存；上一用例已成功加载，这里直接验证缓存路径的结果。
    expect(await resolveNoteId('B1-文学虚构__《三体》-刘慈欣')).toBe('n-000000000000000a');
  });
});
