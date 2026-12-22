/** Feed 生成：永久 URL 纪律、RFC 822 日期、XML 转义、条数上限、JSON Feed 结构。 */
// @vitest-environment node
import { describe, expect, it } from 'vitest';

import {
  buildJsonFeed,
  buildRssFeed,
  collectionFeedNotes,
  FEED_NOTE_LIMIT,
  latestFeedNotes,
  notePath,
  rfc822,
} from '../../scripts/feed-lib.mjs';

const SITE = 'https://example.test/uRead/';
const note = (index: number, partial: Record<string, unknown> = {}) => ({
  slug: `分类__书名${index}`,
  note_id: `n-${String(index).padStart(16, '0')}`,
  title: `书名${index}`,
  tags: ['类型/读书笔记'],
  updated: `2026-12-${String(Math.min(index, 28)).padStart(2, '0')}`,
  excerpt: `摘录${index}`,
  ...partial,
});

describe('feed 基础件', () => {
  it('地址走永久 URL：note_id 优先，缺失才编码 slug', () => {
    expect(notePath({ slug: 'a b', note_id: 'n-0123456789abcdef' })).toBe('read/n-0123456789abcdef');
    expect(notePath({ slug: '分类__《三体》' })).toBe(`read/${encodeURIComponent('分类__《三体》')}`);
  });

  it('RFC 822 日期：日期串补 UTC 零点，非法值返回空串', () => {
    expect(rfc822('2026-12-21')).toBe('Mon, 21 Dec 2026 00:00:00 GMT');
    expect(rfc822('2026-01-05T09:55:06Z')).toBe('Mon, 05 Jan 2026 09:55:06 GMT');
    expect(rfc822('')).toBe('');
    expect(rfc822('昨天')).toBe('');
    expect(rfc822('2026-13-99')).toBe('');
  });

  it('最新 N 篇：倒序、截断、同日期保持输入顺序', () => {
    const notes = [note(1), note(3), note(2)];
    expect(latestFeedNotes(notes, 2).map((n) => n.title)).toEqual(['书名3', '书名2']);
    const sameDay = [note(1, { updated: '2026-12-01' }), note(2, { updated: '2026-12-01' })];
    expect(latestFeedNotes(sameDay).map((n) => n.title)).toEqual(['书名1', '书名2']);
  });
});

describe('RSS 2.0', () => {
  const notes = [note(2), note(1)];

  it('频道带 language、self 链接与最新 lastBuildDate', () => {
    const xml = buildRssFeed({ site: SITE, notes });
    expect(xml).toContain('<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">');
    expect(xml).toContain(`<atom:link href="${SITE}rss.xml" rel="self" type="application/rss+xml"/>`);
    expect(xml).toContain('<language>zh-CN</language>');
    expect(xml).toContain('<lastBuildDate>Wed, 02 Dec 2026 00:00:00 GMT</lastBuildDate>');
  });

  it('条目带永久链接、guid、pubDate 与标签分类', () => {
    const xml = buildRssFeed({ site: SITE, notes });
    expect(xml).toContain(`<link>${SITE}read/n-0000000000000002</link>`);
    expect(xml).toContain(`<guid isPermaLink="true">${SITE}read/n-0000000000000002</guid>`);
    expect(xml).toContain('<pubDate>Wed, 02 Dec 2026 00:00:00 GMT</pubDate>');
    expect(xml).toContain('<category>类型/读书笔记</category>');
    // 倒序：第一篇是最新的
    expect(xml.indexOf('书名2')).toBeLessThan(xml.indexOf('书名1'));
  });

  it('XML 特殊字符全部转义，不把内容当标记', () => {
    const xml = buildRssFeed({
      site: SITE,
      notes: [note(1, { title: 'a & b <script>alert(1)</script>', excerpt: '引号"与\'单引号' })],
    });
    expect(xml).toContain('a &amp; b &lt;script&gt;alert(1)&lt;/script&gt;');
    expect(xml).toContain('引号&quot;与&#39;单引号');
    expect(xml).not.toContain('<script>');
  });

  it('条数有上限，缺日期的条目不硬编 pubDate', () => {
    const many = Array.from({ length: FEED_NOTE_LIMIT + 5 }, (_, i) => note(i + 1));
    const xml = buildRssFeed({ site: SITE, notes: many });
    expect(xml.match(/<item>/g)).toHaveLength(FEED_NOTE_LIMIT);
    expect(xml).not.toContain('<pubDate></pubDate>');
    const noDate = buildRssFeed({ site: SITE, notes: [note(1, { updated: '' })] });
    expect(noDate).not.toContain('<pubDate>');
    expect(noDate).not.toContain('<lastBuildDate>');
  });
});

describe('JSON Feed 1.1', () => {
  it('结构完整：版本、home/feed url、语言、条目字段', () => {
    const feed = JSON.parse(buildJsonFeed({ site: SITE, notes: [note(2), note(1)] }));
    expect(feed.version).toBe('https://jsonfeed.org/version/1.1');
    expect(feed.home_page_url).toBe(SITE);
    expect(feed.feed_url).toBe(`${SITE}feed.json`);
    expect(feed.language).toBe('zh-CN');
    expect(feed.items).toHaveLength(2);
    expect(feed.items[0]).toMatchObject({
      id: `${SITE}read/n-0000000000000002`,
      url: `${SITE}read/n-0000000000000002`,
      title: '书名2',
      content_text: '摘录2',
      date_modified: '2026-12-02',
      tags: ['类型/读书笔记'],
    });
  });

  it('缺日期与标签时不输出空字段', () => {
    const feed = JSON.parse(buildJsonFeed({ site: SITE, notes: [note(1, { updated: '', tags: [] })] }));
    expect(feed.items[0]).not.toHaveProperty('date_modified');
    expect(feed.items[0]).not.toHaveProperty('tags');
  });
});

describe('分栏目 feed', () => {
  const options = {
    site: SITE,
    notes: [note(1)],
    title: '年度书单 · uRead',
    description: '十本值得重读的书',
    homeUrl: `${SITE}lists/l1/`,
    feedUrl: `${SITE}lists/l1/rss.xml`,
  };

  it('RSS 用自己的标题、说明、主页与 self 地址，条目地址仍是全站永久 URL', () => {
    const xml = buildRssFeed(options);
    expect(xml).toContain('<title>年度书单 · uRead</title>');
    expect(xml).toContain('<description>十本值得重读的书</description>');
    expect(xml).toContain(`<link>${SITE}lists/l1/</link>`);
    expect(xml).toContain(`<atom:link href="${SITE}lists/l1/rss.xml" rel="self"`);
    expect(xml).toContain(`<link>${SITE}read/n-0000000000000001</link>`);
  });

  it('JSON Feed 同步使用栏目地址', () => {
    const feed = JSON.parse(buildJsonFeed({ ...options, feedUrl: `${SITE}lists/l1/feed.json` }));
    expect(feed.title).toBe('年度书单 · uRead');
    expect(feed.home_page_url).toBe(`${SITE}lists/l1/`);
    expect(feed.feed_url).toBe(`${SITE}lists/l1/feed.json`);
    expect(feed.items[0].url).toBe(`${SITE}read/n-0000000000000001`);
  });

  it('栏目条目按 note_slug 取笔记，slug 缺失才用 note_id，重复只留一次', () => {
    const notes = [note(1), note(2), note(3)];
    const picked = collectionFeedNotes(notes, {
      books: [
        { note_slug: notes[0].slug },
        { note_id: notes[1].note_id },
        { note_slug: notes[0].slug },
        { note_slug: '不存在的', note_id: notes[2].note_id },
        {},
      ],
    });
    expect(picked.map((item) => item.title)).toEqual(['书名1', '书名2', '书名3']);
  });
});
