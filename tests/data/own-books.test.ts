/**
 * 自著书稿 CTA：单一数据源一致性 + 占位矩阵。
 *
 * 数据只允许一份（own-books.json）；封面映射、公开笔记、静态书页都围绕它核对。
 * 占位规则的目标是「宁可显示占位文字，也绝不出死链」。
 */
// @vitest-environment node
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { OWN_BOOK_PLACEHOLDER, resolveOwnBookCta } from '../../src/domain/own-book-cta.mjs';
import { ownBooks, ownBookBySlug } from '../../src/data/ownBooks';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const readJson = (file: string) => JSON.parse(readFileSync(path.join(ROOT, file), 'utf8'));

const canonical = readJson('src/data/own-books.json').books as Array<{
  slug: string; title: string; direction: string; landingUrl: string; readerId: string;
}>;

describe('自著书稿单一数据源', () => {
  it('四部书稿的 slug 唯一，落地页是 https，阅读器 id 是 12 位小写十六进制', () => {
    expect(canonical).toHaveLength(4);
    expect(new Set(canonical.map((b) => b.slug)).size).toBe(4);
    for (const book of canonical) {
      expect(book.landingUrl, book.slug).toMatch(/^https:\/\//);
      expect(book.readerId, book.slug).toMatch(/^[0-9a-f]{12}$/);
      expect(['THINK', 'CREATE']).toContain(book.direction);
    }
  });

  it('每个书稿 slug 都对应一篇真实公开笔记：CTA 不会挂在不存在的内容上', () => {
    const notes = readJson('public/notes/notes.json');
    const slugs = new Set((Array.isArray(notes) ? notes : notes.notes ?? []).map((n: { slug: string }) => n.slug));
    for (const book of canonical) expect(slugs.has(book.slug), book.slug).toBe(true);
  });

  it('封面映射与数据源同集合：slug 与标题都不漂移', () => {
    const covers = readJson('media/own-book-covers.json').covers as Record<string, { title: string; source_url: string }>;
    expect(Object.keys(covers).sort()).toEqual(canonical.map((b) => b.slug).sort());
    for (const book of canonical) {
      expect(covers[book.slug].title, book.slug).toBe(book.title);
      expect(covers[book.slug].source_url, book.slug).toBe(book.landingUrl);
    }
  });

  it('应用端派生：readerUrl 由 readerId 拼出，查询顺序与书籍索引一致', () => {
    expect(ownBooks).toHaveLength(4);
    for (const book of ownBooks) {
      expect(book.readerUrl).toBe(`https://zhubao315.github.io/uRead/books/reader.html?id=${book.readerId}`);
      expect(ownBookBySlug[book.slug]).toBe(book);
    }
  });
});

describe('书稿 CTA 占位矩阵', () => {
  const full = { title: '知识库工程学', direction: 'THINK', landingUrl: 'https://example.com/book/', readerId: '38036cf7bf29' };

  it('目标齐全：两个链接都给出，无占位', () => {
    expect(resolveOwnBookCta(full)).toMatchObject({
      landing: 'https://example.com/book/',
      readerId: '38036cf7bf29',
      placeholders: [],
    });
  });

  it('目录里查不到这本书：在线阅读降级为占位，绝不留死链', () => {
    const cta = resolveOwnBookCta(full, { readerAvailable: false });
    expect(cta.readerId).toBeUndefined();
    expect(cta.landing).toBe('https://example.com/book/');
    expect(cta.placeholders).toEqual([OWN_BOOK_PLACEHOLDER.reader]);
  });

  it('落地页缺失：只占位落地页，阅读器照常', () => {
    const cta = resolveOwnBookCta({ ...full, landingUrl: '' });
    expect(cta.landing).toBeUndefined();
    expect(cta.readerId).toBe('38036cf7bf29');
    expect(cta.placeholders).toEqual([OWN_BOOK_PLACEHOLDER.landing]);
  });

  it('非法 URL 与非法 id 一律不当链接渲染', () => {
    const cta = resolveOwnBookCta({ ...full, landingUrl: 'javascript:alert(1)', readerId: 'xyz' });
    expect(cta.landing).toBeUndefined();
    expect(cta.readerId).toBeUndefined();
    expect(cta.placeholders).toEqual([OWN_BOOK_PLACEHOLDER.empty]);
  });

  it('两项目标都缺：收敛成一句「书稿链接整理中」，不重复占位', () => {
    const cta = resolveOwnBookCta({ title: '未命名' });
    expect(cta.placeholders).toEqual([OWN_BOOK_PLACEHOLDER.empty]);
  });
});
