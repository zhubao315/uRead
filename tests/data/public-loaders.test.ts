/**
 * 公开数据取数层的分支：404 与真错误分开、非 Error 拒绝、轮询只在版本变化时回调、
 * 失败不缓存、id-map 兜底失败不打断列表、详情解析的每种回退。
 */
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

const manifest = {
  version: 'v1', generated_at: '2026-12-01T00:00:00Z', note_count: 1, audio_count: 0,
  source: 'github', repo: 'r', branch: 'main', note_path: 'p',
};
const index = [{
  slug: 'B1__甲', note_id: 'n-0123456789abcdef', title: '甲', author: '作者甲', category: 'B1',
  updated: '2026-12-01', tags: ['类型/读书笔记'], aliases: [], excerpt: '摘要甲', audio: false,
  content_hash: 'hash-a', source_path: 'B1/甲.md',
}];
const detail = {
  ...index[0], created: '', source: '', status: '', body: '# 甲正文', source_ref: { path: 'p', sha: '', url: '' },
};
const idMap = { by_slug: { 'B1__甲': 'n-0123456789abcdef' }, by_id: { 'n-0123456789abcdef': 'B1__甲' }, hashes: { 'n-0123456789abcdef': 'hash-a' }, renamed: [] };

const jsonResponse = (body: unknown, ok = true, status = 200) => ({
  // 真 fetch 每次给新对象：深拷贝避免调用方原地修改污染后续用例。
  ok, status, json: async () => structuredClone(body),
}) as Response;

const stubFetch = (handler: (url: string) => unknown) => {
  const mock = vi.fn(async (input: RequestInfo | URL) => handler(String(input)));
  vi.stubGlobal('fetch', mock);
  return mock;
};

/** 每个用例拿一份全新的模块，避免模块级缓存（id-map / backlinks / search-text）串扰。 */
const freshNotes = async () => { vi.resetModules(); return import('../../src/data/publicNotes'); };
const freshLists = async () => { vi.resetModules(); return import('../../src/data/publicLists'); };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('公开笔记取数', () => {
  it('非 2xx 一律抛错，调用方才能区分 404 与真错误', async () => {
    const { getJson } = await freshNotes();
    stubFetch(() => jsonResponse({}, false, 500));
    await expect(getJson('/x.json')).rejects.toThrow('500');
  });

  it('manifest 404 说「还没生成」，500 与非 Error 拒绝说「读取失败」', async () => {
    let mod = await freshNotes();
    stubFetch(() => jsonResponse({}, false, 404));
    expect((await mod.loadPublicNotes()).error).toBe('尚未生成公开笔记');

    mod = await freshNotes();
    stubFetch(() => jsonResponse({}, false, 500));
    expect((await mod.loadPublicNotes()).error).toContain('读取公开笔记失败：500');

    mod = await freshNotes();
    vi.stubGlobal('fetch', vi.fn(async () => { throw 'boom'; }));
    expect((await mod.loadPublicNotes()).error).toBe('读取公开笔记失败：boom');
  });

  it('轮询只在版本变化时回调，出错被吞掉，停止后不再请求', async () => {
    let version = 'v1';
    let fail = false;
    const fetchMock = stubFetch((url) => {
      if (fail) throw new Error('network down');
      if (url.includes('manifest.json')) return jsonResponse({ ...manifest, version });
      if (url.includes('index.json')) return jsonResponse(index);
      return jsonResponse({});
    });
    const { watchPublicNotes } = await freshNotes();
    const onChange = vi.fn();
    const stop = watchPublicNotes('v1', onChange, 10);

    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(onChange).not.toHaveBeenCalled();

    version = 'v2';
    await vi.waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    expect(onChange.mock.calls[0][0].manifest.version).toBe('v2');
    expect(onChange.mock.calls[0][0].notes[0].body).toBe('摘要甲');

    fail = true;
    version = 'v3';
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(onChange).toHaveBeenCalledTimes(1);

    fail = false;
    await vi.waitFor(() => expect(onChange).toHaveBeenCalledTimes(2));

    stop();
    const calls = fetchMock.mock.calls.length;
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(fetchMock.mock.calls.length).toBe(calls);
  });

  it('页面回到前台立即轮询一次', async () => {
    const fetchMock = stubFetch((url) => (
      url.includes('manifest.json') ? jsonResponse({ ...manifest, version: 'v2' }) : jsonResponse(index)
    ));
    const { watchPublicNotes } = await freshNotes();
    const stop = watchPublicNotes('v1', vi.fn(), 60_000);
    const before = fetchMock.mock.calls.length;
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.waitFor(() => expect(fetchMock.mock.calls.length).toBeGreaterThan(before));
    stop();
  });

  it('backlinks 缺 links 字段时返回空表；失败不缓存失败结果', async () => {
    const { loadBacklinks } = await freshNotes();
    let fail = true;
    stubFetch(() => (fail ? Promise.reject(new Error('断网')) : jsonResponse({})));
    await expect(loadBacklinks()).rejects.toThrow('断网');
    fail = false;
    await expect(loadBacklinks()).resolves.toEqual({});
  });

  it('全文索引：带版本走 HTTP 缓存、不带版本 no-store；失败后可重试', async () => {
    const { loadSearchText, resetSearchTextCache } = await freshNotes();
    const fetchMock = stubFetch((url) => (
      url.includes('?v=v9') ? jsonResponse({ entries: { a: '全文' } }) : jsonResponse({ b: '另一段' })
    ));
    await expect(loadSearchText('high', 'v9')).resolves.toEqual({ a: '全文' });
    expect(fetchMock.mock.calls[0][0]).toContain('search-text.json?v=v9');

    resetSearchTextCache();
    await expect(loadSearchText()).resolves.toEqual({ b: '另一段' });
    expect(fetchMock.mock.calls[1][0]).not.toContain('?v=');

    resetSearchTextCache();
    let fail = true;
    stubFetch(() => (fail ? jsonResponse({}, false, 503) : jsonResponse({ c: '恢复' })));
    await expect(loadSearchText()).rejects.toThrow('503');
    fail = false;
    await expect(loadSearchText()).resolves.toEqual({ c: '恢复' });
  });

  it('轻量索引：空表不拉 id-map；缺 note_id 时用 id-map 兜底；兜底失败保持原样', async () => {
    let mod = await freshNotes();
    let fetchMock = stubFetch(() => jsonResponse([]));
    await expect(mod.loadNoteIndex()).resolves.toEqual([]);
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('id-map'))).toBe(false);

    mod = await freshNotes();
    fetchMock = stubFetch(() => jsonResponse(index));
    await expect(mod.loadNoteIndex()).resolves.toHaveLength(1);
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('id-map'))).toBe(false);

    mod = await freshNotes();
    const legacy = [{ ...index[0], note_id: undefined, slug: 'B1__甲' }, { ...index[0], note_id: undefined, slug: '未知' }];
    stubFetch((url) => (url.includes('id-map') ? jsonResponse(idMap) : jsonResponse(legacy)));
    const filled = await mod.loadNoteIndex();
    expect(filled[0].note_id).toBe('n-0123456789abcdef');
    expect(filled[1].note_id).toBe('');

    mod = await freshNotes();
    stubFetch((url) => {
      if (url.includes('id-map')) throw new Error('id-map 挂了');
      return jsonResponse(legacy);
    });
    const kept = await mod.loadNoteIndex();
    expect(kept[0].note_id).toBeUndefined();
  });

  it('详情解析：永久 ID 查不到就是 null；slug 经 id-map 还原；未知地址不伪造内容', async () => {
    let mod = await freshNotes();
    stubFetch((url) => (url.includes('id-map') ? jsonResponse(idMap) : jsonResponse({})));
    await expect(mod.loadNoteDetail('n-ffffffffffffffff')).resolves.toBeNull();

    mod = await freshNotes();
    stubFetch((url) => {
      if (url.includes('id-map')) return jsonResponse(idMap);
      if (url.includes('slugs.json')) return jsonResponse({ 'B1__甲': 'hash-a' });
      if (url.includes('detail/hash-a.json')) return jsonResponse(detail);
      return jsonResponse({});
    });
    await expect(mod.loadNoteDetail('B1__甲')).resolves.toMatchObject({ title: '甲' });

    mod = await freshNotes();
    stubFetch((url) => {
      if (url.includes('id-map')) return jsonResponse(idMap);
      if (url.includes('slugs.json')) return jsonResponse({ 'B1__甲': 'hash-a' });
      if (url.includes('detail/hash-a.json')) return jsonResponse(detail);
      return jsonResponse({});
    });
    await expect(mod.loadNoteDetail('完全不存在的地址')).resolves.toBeNull();
    await expect(mod.loadNoteDetail('n-0123456789abcdef')).resolves.toMatchObject({ title: '甲' });
  });
});

describe('公开栏目取数', () => {
  const theme = { id: 't1', kind: 'theme', slug: 't1', title: '主题阅读', description: '说明', tags: ['古典'], updated: '', body: '', books: [{ name: '《甲》', author: '甲作者', note: '', note_slug: '', note_title: '', detail: '' }], book_count: 1, linked_notes: 0, source_ref: { path: 'p', sha: '' }, content_hash: 'h' };
  const listsManifest = { version: 'lv1', theme_count: 1, booklist_count: 0, generated_at: '', source: 'github', note_path: 'p' };

  it('404 说「还没生成」，其他错误按原样报出，非 Error 也能报', async () => {
    let mod = await freshLists();
    stubFetch(() => jsonResponse({}, false, 404));
    expect((await mod.loadPublicLists()).error).toBe('尚未生成主题与书单');

    mod = await freshLists();
    stubFetch(() => jsonResponse({}, false, 500));
    expect((await mod.loadPublicLists()).error).toContain('读取失败：500');

    mod = await freshLists();
    vi.stubGlobal('fetch', vi.fn(async () => { throw 'boom'; }));
    expect((await mod.loadPublicLists()).error).toBe('读取失败：boom');
  });

  it('成功时返回主题与书单，并带上 manifest', async () => {
    stubFetch((url) => (
      url.includes('manifest.json') ? jsonResponse(listsManifest)
        : url.includes('themes.json') ? jsonResponse([theme]) : jsonResponse([])
    ));
    const { loadPublicLists } = await freshLists();
    const result = await loadPublicLists();
    expect(result).toMatchObject({ available: true, manifest: { version: 'lv1' } });
    expect(result.themes[0].title).toBe('主题阅读');
    expect(result.booklists).toEqual([]);
  });

  it('过滤：空查询原样返回；标题/标签/书目都能命中；多词取 AND', async () => {
    const { filterLists } = await freshLists();
    const base = { kind: 'theme' as const, slug: '', updated: '', body: '', books: [], book_count: 0, linked_notes: 0, source_ref: { path: '', sha: '' }, content_hash: '' };
    const lists = [
      { ...base, id: 'a', title: '古典文学', description: '', tags: ['诗词'], books: [{ name: '《杜甫》', author: '仇兆鳌', note: '', note_slug: '', note_title: '', detail: '' }] },
      { ...base, id: 'b', title: '投资', description: '', tags: [], books: [] },
    ];
    expect(filterLists(lists, '  ')).toBe(lists);
    expect(filterLists(lists, '杜甫').map((l) => l.id)).toEqual(['a']);
    expect(filterLists(lists, '古典 诗词').map((l) => l.id)).toEqual(['a']);
    expect(filterLists(lists, '古典 投资')).toEqual([]);
  });

  it('轮询只在版本变化时回调；出错被吞掉；停止后不再请求', async () => {
    let version = 'lv1';
    let fail = false;
    const fetchMock = stubFetch((url) => {
      if (fail) throw new Error('network down');
      if (url.includes('manifest.json')) return jsonResponse({ ...listsManifest, version });
      if (url.includes('themes.json')) return jsonResponse([theme]);
      return jsonResponse([]);
    });
    const { watchPublicLists } = await freshLists();
    const onChange = vi.fn();
    const stop = watchPublicLists('lv1', onChange, 10);

    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(onChange).not.toHaveBeenCalled();

    version = 'lv2';
    await vi.waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));

    fail = true;
    version = 'lv3';
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(onChange).toHaveBeenCalledTimes(1);

    fail = false;
    await vi.waitFor(() => expect(onChange).toHaveBeenCalledTimes(2));

    stop();
    const calls = fetchMock.mock.calls.length;
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(fetchMock.mock.calls.length).toBe(calls);
  });
});
