/**
 * Service Worker 缓存策略护栏。
 *
 * 2026-12 实测踩过的坑：运行时缓存曾在 respondWith 上交响应之后才 clone，
 * 响应体已被消费，所有写入都抛「Response body is already used」——
 * 缓存永远是空的，离线深链白屏，而在线体验毫无异常，极难发现。
 * 这些断言把这个时机问题和容量上限钉死。
 */
// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const sw = readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8');
/** 所有真正写入缓存的调用点（函数声明本身不算）。 */
const putCallLines = sw.split('\n').filter((line) => line.includes('event.waitUntil(putBounded('));

describe('Service Worker 缓存策略', () => {
  it('正文与搜索全文永不进缓存：白名单只收体积可控的目录 JSON', () => {
    expect(sw).toContain("'/uRead/notes/index.json'");
    expect(sw).toContain("'/uRead/notes/id-map.json'");
    expect(sw).not.toContain("'/uRead/notes/notes.json'");
    expect(sw).not.toContain('search-text.json');
  });

  it('响应先同步克隆再上交：putBounded 内部不许 clone', () => {
    const body = sw.slice(sw.indexOf('async function putBounded'), sw.indexOf('self.addEventListener'));
    expect(body).not.toContain('.clone()');
    // 每个写入点都必须在上交响应前同步克隆（参数求值即克隆）。
    expect(putCallLines.length).toBeGreaterThanOrEqual(4);
    for (const line of putCallLines) expect(line).toContain('response.clone()');
  });

  it('每类运行时缓存都有条目上限，不会无限膨胀', () => {
    const limits = putCallLines
      .map((line) => /\s(\d+)\)\);?$/.exec(line.trim())?.[1])
      .filter((value): value is string => value !== undefined)
      .map(Number);
    expect(limits.length).toBeGreaterThanOrEqual(3);
    for (const limit of limits) expect(limit).toBeGreaterThan(0);
    expect(sw).toMatch(/const DETAIL_MAX_ENTRIES = \d+;/);
    expect(sw).toContain('MAX_JSON_BYTES');
  });

  it('导航断网先查访问过的同一地址，再回落首页壳', () => {
    const nav = sw.slice(sw.indexOf("mode === 'navigate'"), sw.indexOf("startsWith('/uRead/assets/')"));
    expect(nav.indexOf('NAV_CACHE')).toBeLessThan(nav.indexOf("'/uRead/index.html'"));
  });

  it('笔记详情按需缓存（读过的那篇离线可读），且只匹配 detail JSON', () => {
    expect(sw).toMatch(/const DETAIL_PATH = \/\^\\\/uRead\\\/notes\\\/detail\\\/\[\^\/\]\+\\\.json\$\//);
    expect(sw).toContain('DETAIL_CACHE');
  });

  it('缓存名带版本号：升级时旧 uread-* 缓存会被清理', () => {
    expect(sw).toContain("key.startsWith('uread-') && !ALL_CACHES.includes(key)");
    expect(sw).toMatch(/const SHELL_CACHE = 'uread-shell-v\d+'/);
  });

  it('新外壳不自动接管：install 不 skipWaiting，由页面的更新提示发消息激活', () => {
    // 自动 skipWaiting 会把正在阅读的页面换成新旧混合资源；现在等用户点「立即更新」。
    const install = sw.slice(sw.indexOf("addEventListener('install'"), sw.indexOf("addEventListener('message'"));
    expect(install).not.toContain('self.skipWaiting()');
    expect(sw).toContain("event.data?.type === 'SKIP_WAITING'");
    expect(sw).toContain('self.skipWaiting()');
  });
});
