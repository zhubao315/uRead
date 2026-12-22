/**
 * 数据库打开的关键失败路径。
 *
 * 背景：blocked 没有超时会让全站永远停在骨架屏；失败的 Promise 被缓存则
 * 之后每次读写一起死。这些分支最容易在真实浏览器里才暴露，这里用假
 * IDBFactory 把它们钉住。
 */
// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  closeDatabase, IndexedDbBlockedError, MIGRATIONS, openDatabase, OPEN_TIMEOUT_MS, STORES,
} from '../../src/data/db';

type Handler = ((event?: unknown) => void) | null;
interface MockRequest {
  onsuccess: Handler;
  onerror: Handler;
  onblocked: Handler;
  onupgradeneeded: Handler;
  result: { close: () => void };
  error: Error | null;
}

const mockRequest = (partial: Partial<MockRequest> = {}): MockRequest => ({
  onsuccess: null,
  onerror: null,
  onblocked: null,
  onupgradeneeded: null,
  result: { close: vi.fn() },
  error: null,
  ...partial,
});

afterEach(() => {
  closeDatabase();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('IndexedDB 打开路径', () => {
  it('没有 IndexedDB 时明确报错，不静默降级', async () => {
    vi.stubGlobal('indexedDB', undefined);
    await expect(openDatabase()).rejects.toThrow('不支持 IndexedDB');
  });

  it('被其他标签页占用：blocked 立即拒绝，不等超时', async () => {
    const request = mockRequest();
    vi.stubGlobal('indexedDB', { open: () => request });
    const opening = openDatabase();
    const rejection = expect(opening).rejects.toMatchObject({ reason: 'blocked' });
    request.onblocked?.();
    await rejection;
  });

  it('打开超时：拒绝、允许下一次重试，迟到的成功连接会被关闭', async () => {
    vi.useFakeTimers();
    const closed = vi.fn();
    const request = mockRequest({ result: { close: closed } });
    const open = vi.fn(() => request);
    vi.stubGlobal('indexedDB', { open });

    const opening = openDatabase();
    const rejection = expect(opening).rejects.toBeInstanceOf(IndexedDbBlockedError);
    await vi.advanceTimersByTimeAsync(OPEN_TIMEOUT_MS + 1);
    await rejection;

    // 超时之后才成功的连接必须关掉，否则泄漏句柄。
    request.onsuccess?.();
    expect(closed).toHaveBeenCalledTimes(1);

    // 失败没有被缓存成永不落定的 Promise：下一次调用重新发起 open。
    const retry = openDatabase();
    expect(open).toHaveBeenCalledTimes(2);
    request.onsuccess?.();
    await expect(retry).resolves.toBe(request.result);
  });

  it('打开失败时优先用浏览器给的 error，没有则给出明确默认错误', async () => {
    const request = mockRequest({ error: null });
    vi.stubGlobal('indexedDB', { open: () => request });

    const opening = openDatabase();
    const rejection = expect(opening).rejects.toThrow('无法打开 IndexedDB');
    request.onerror?.();
    await rejection;

    request.error = new Error('磁盘配额不足');
    const retry = openDatabase();
    const second = expect(retry).rejects.toThrow('磁盘配额不足');
    request.onerror?.();
    await second;
  });

  it('closeDatabase 关闭已打开的连接；没有连接时也不报错', async () => {
    closeDatabase();
    const closed = vi.fn();
    const request = mockRequest({ result: { close: closed } });
    vi.stubGlobal('indexedDB', { open: () => request });
    const opening = openDatabase();
    request.onsuccess?.();
    await opening;
    closeDatabase();
    await Promise.resolve();
    expect(closed).toHaveBeenCalled();
  });

  it('迁移是幂等的：已存在的 store 不重建，新 store 补齐索引', () => {
    const createIndex = vi.fn();
    const createObjectStore = vi.fn(() => ({ createIndex }));
    const db = {
      objectStoreNames: { contains: (name: string) => name === 'books' },
      createObjectStore,
    };
    MIGRATIONS[1](db as unknown as IDBDatabase, {} as IDBTransaction);
    expect(createObjectStore).toHaveBeenCalledTimes(STORES.length - 1);
    expect(createObjectStore).not.toHaveBeenCalledWith('books', expect.anything());
    expect(createObjectStore).toHaveBeenCalledWith('notes', { keyPath: 'id' });
    expect(createIndex).toHaveBeenCalledWith('by_book', 'book_id');
  });
});
