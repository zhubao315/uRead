/**
 * RSS 2.0 与 JSON Feed 1.1 生成（纯函数，无 IO）。
 *
 * 只收录真实公开内容；地址一律走永久 URL（note_id 优先，缺失才退回 slug）：
 * 订阅者存下的是不会因笔记改名而断掉的地址。
 */

export const FEED_NOTE_LIMIT = 30;

/** 笔记的永久路径（与站内 noteHref / sitemap 同一纪律）。 */
export function notePath(note) {
  return `read/${note.note_id || encodeURIComponent(String(note.slug ?? ''))}`;
}

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[ch]));

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * 日期 → RFC 822（RSS 2.0 规定的 pubDate 格式），UTC 输出保证可复现。
 * 只接受 yyyy-mm-dd 开头的日期串；无法解析返回空串（调用方据此省略元素）。
 */
export function rfc822(value) {
  const text = String(value ?? '');
  if (!/^\d{4}-\d{2}-\d{2}/.test(text)) return '';
  const date = new Date(text.length === 10 ? `${text}T00:00:00Z` : text);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${DAYS[date.getUTCDay()]}, ${pad(date.getUTCDate())} ${MONTHS[date.getUTCMonth()]} `
    + `${date.getUTCFullYear()} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())} GMT`;
}

/** 最新 N 篇：按 updated 倒序，稳定排序（同日期保持输入顺序）。 */
export function latestFeedNotes(notes, limit = FEED_NOTE_LIMIT) {
  return [...notes]
    .sort((a, b) => String(b.updated ?? '').localeCompare(String(a.updated ?? '')))
    .slice(0, limit);
}

export function buildRssFeed({ site, notes, limit = FEED_NOTE_LIMIT }) {
  const items = latestFeedNotes(notes, limit);
  const lastBuildDate = items.map((note) => rfc822(note.updated)).find(Boolean) ?? '';
  const itemXml = items.map((note) => {
    const url = `${site}${notePath(note)}`;
    const pubDate = rfc822(note.updated);
    const categories = (note.tags ?? []).map((tag) => `    <category>${esc(tag)}</category>`).join('\n');
    return `  <item>
    <title>${esc(note.title)}</title>
    <link>${esc(url)}</link>
    <guid isPermaLink="true">${esc(url)}</guid>${pubDate ? `\n    <pubDate>${pubDate}</pubDate>` : ''}
    <description>${esc(note.excerpt ?? '')}</description>${categories ? `\n${categories}` : ''}
  </item>`;
  }).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>uRead 最新读书笔记</title>
  <link>${site}</link>
  <description>个人阅读档案与知识沉淀：最新公开读书笔记</description>
  <language>zh-CN</language>${lastBuildDate ? `\n  <lastBuildDate>${lastBuildDate}</lastBuildDate>` : ''}
  <atom:link href="${site}rss.xml" rel="self" type="application/rss+xml"/>
${itemXml}
</channel>
</rss>
`;
}

export function buildJsonFeed({ site, notes, limit = FEED_NOTE_LIMIT }) {
  const items = latestFeedNotes(notes, limit);
  return `${JSON.stringify({
    version: 'https://jsonfeed.org/version/1.1',
    title: 'uRead 最新读书笔记',
    home_page_url: site,
    feed_url: `${site}feed.json`,
    description: '个人阅读档案与知识沉淀：最新公开读书笔记',
    language: 'zh-CN',
    items: items.map((note) => ({
      id: `${site}${notePath(note)}`,
      url: `${site}${notePath(note)}`,
      title: String(note.title ?? ''),
      content_text: String(note.excerpt ?? ''),
      ...(note.updated ? { date_modified: String(note.updated) } : {}),
      ...(note.tags?.length ? { tags: note.tags } : {}),
    })),
  }, null, 2)}\n`;
}
