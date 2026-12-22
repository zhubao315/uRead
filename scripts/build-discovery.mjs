#!/usr/bin/env node
/** 生成静态发现文件：sitemap.xml / rss.xml / robots.txt。只收录真实公开内容。 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildLlmsTxt } from './llms-txt-lib.mjs';
import { excerptFromBody } from './plain-text.mjs';
import { buildJsonFeed, buildRssFeed, collectionFeedNotes, FEED_NOTE_LIMIT, notePath } from './feed-lib.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://zhubao315.github.io/uRead/';
const readJson = async (file) => JSON.parse(await readFile(path.join(ROOT, file), 'utf8'));
const notes = await readJson('public/notes/index.json');
const themes = await readJson('public/lists/themes.json');
const lists = await readJson('public/lists/booklists.json');
const books = (await readJson('dist/books/aggregate.json')).books;

const noteUrl = (n) => notePath(n);

const urls = [
  '', 'read', 'booklists', 'find', 'reader', 'workspace', 'docs/',
  // 只收录永久地址（note_id）：旧中文 slug 会客户端跳转到这里，进 sitemap 是重复内容。
  ...notes.map(noteUrl),
  ...themes.map((t) => `themes/${t.id}`),
  ...lists.map((l) => `lists/${l.id}`),
  ...books.map((b) => `books/${b.id}`),
  'books/',
];
const lastmod = (value) => (/^\d{4}-\d{2}-\d{2}/.test(String(value ?? '')) ? `<lastmod>${String(value).slice(0, 10)}</lastmod>` : '');
const entry = (u, mod = '') => `  <url><loc>${SITE}${u}</loc>${mod}</url>`;
const noteByUrl = new Map(notes.map((n) => [noteUrl(n), n]));
const collectionByUrl = new Map([
  ...themes.map((t) => [`themes/${t.id}`, t]),
  ...lists.map((l) => [`lists/${l.id}`, l]),
]);
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => entry(u, lastmod((noteByUrl.get(u) ?? collectionByUrl.get(u))?.updated))).join('\n')}
</urlset>\n`;

const rss = buildRssFeed({ site: SITE, notes });
const jsonFeed = buildJsonFeed({ site: SITE, notes });

// 分栏目订阅：主题与书单各自一份 RSS + JSON Feed，条目是该栏目引用的笔记。
const collectionFeeds = [];
for (const [section, items] of [['themes', themes], ['lists', lists]]) {
  for (const collection of items) {
    const dir = path.join(ROOT, 'dist', section, collection.id);
    await mkdir(dir, { recursive: true });
    const feedNotes = collectionFeedNotes(notes, collection);
    const homeUrl = `${SITE}${section}/${collection.id}/`;
    const options = {
      site: SITE,
      notes: feedNotes,
      title: `${collection.title} · uRead`,
      description: excerptFromBody(collection.description) || `${collection.title}：主题阅读与书单推荐`,
      homeUrl,
      feedUrl: `${homeUrl}rss.xml`,
    };
    await writeFile(path.join(dir, 'rss.xml'), buildRssFeed(options), 'utf8');
    await writeFile(path.join(dir, 'feed.json'), buildJsonFeed({ ...options, feedUrl: `${homeUrl}feed.json` }), 'utf8');
    collectionFeeds.push(`${section}/${collection.id} (${feedNotes.length})`);
  }
}

const robots = `User-agent: *\nAllow: /\nSitemap: ${SITE}sitemap.xml\n`;
await mkdir(path.join(ROOT, 'dist'), { recursive: true });
await writeFile(path.join(ROOT, 'dist/sitemap.xml'), sitemap, 'utf8');
await writeFile(path.join(ROOT, 'dist/rss.xml'), rss, 'utf8');
await writeFile(path.join(ROOT, 'dist/feed.json'), jsonFeed, 'utf8');
await writeFile(path.join(ROOT, 'dist/robots.txt'), robots, 'utf8');
await writeFile(path.join(ROOT, 'dist/llms.txt'), buildLlmsTxt({ site: SITE, notes, themes, lists, books }), 'utf8');
console.log(`发现文件已生成：${urls.length} 条 URL / ${FEED_NOTE_LIMIT} 条上限的 RSS + JSON Feed / ${collectionFeeds.length} 份栏目 feed / llms.txt`);
