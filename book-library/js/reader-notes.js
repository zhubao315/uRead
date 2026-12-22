/**
 * uRead 静态书库 — 书内搜索与高亮标记的纯规则。
 *
 * 存储（localStorage）与 DOM 由 reader-notes-ui.js 负责；这里只放
 * 可单测的规则：脏数据容错、去重、摘录归一化与截断。
 */

export const HIGHLIGHT_STORAGE_PREFIX = 'uread:highlights:';
export const SEARCH_RESULT_LIMIT = 200;
export const HIGHLIGHT_MAX_TEXT = 200;

const CFI_LIKE = /^epubcfi\(/;

/** 每本书独立的存储键：标记只属于这本书。 */
export function highlightKey(bookId) {
  return `${HIGHLIGHT_STORAGE_PREFIX}${bookId}`;
}

/**
 * 解析已存的标记：坏 JSON、非数组、坏条目一律丢弃，
 * 一条脏数据不能打断整本书的阅读。
 */
export function parseHighlights(raw) {
  let list;
  try { list = JSON.parse(raw || '[]'); } catch { return []; }
  if (!Array.isArray(list)) return [];
  return list
    .filter((item) => item && typeof item.cfi === 'string' && CFI_LIKE.test(item.cfi))
    .map((item) => ({
      cfi: item.cfi,
      text: String(item.text ?? '').slice(0, HIGHLIGHT_MAX_TEXT),
      createdAt: String(item.createdAt ?? ''),
    }));
}

/** 去重（同一 CFI 只留第一条）并序列化；cfi 非法的条目丢弃。 */
export function serializeHighlights(list) {
  const seen = new Set();
  const clean = [];
  for (const item of list ?? []) {
    if (!item?.cfi || !CFI_LIKE.test(item.cfi) || seen.has(item.cfi)) continue;
    seen.add(item.cfi);
    clean.push({
      cfi: item.cfi,
      text: String(item.text ?? '').slice(0, HIGHLIGHT_MAX_TEXT),
      createdAt: item.createdAt || new Date().toISOString(),
    });
  }
  return JSON.stringify(clean);
}

/** 新增一条：同一 CFI 覆盖旧条目，最新在前。 */
export function addHighlight(list, entry) {
  return [{
    cfi: entry.cfi,
    text: String(entry.text ?? '').slice(0, HIGHLIGHT_MAX_TEXT),
    createdAt: entry.createdAt || new Date().toISOString(),
  }, ...(list ?? []).filter((item) => item.cfi !== entry.cfi)];
}

export function removeHighlight(list, cfi) {
  return (list ?? []).filter((item) => item.cfi !== cfi);
}

/**
 * 搜索结果的归一化与截断：只保留可跳转的 CFI 与非空摘录，
 * remaining 是还能再收多少条（整本搜索时边搜边收）。
 */
export function normalizeSearchResults(subitems, remaining = SEARCH_RESULT_LIMIT) {
  if (remaining <= 0) return [];
  return (subitems ?? [])
    .filter((item) => item && typeof item.cfi === 'string' && CFI_LIKE.test(item.cfi))
    .slice(0, remaining)
    .map((item) => ({
      cfi: item.cfi,
      excerpt: excerptText(item.excerpt),
    }));
}

/** foliate 的摘录是 { pre, match, post }（跨节点时拼接）；字符串形态一并兼容。 */
function excerptText(value) {
  const text = value && typeof value === 'object'
    ? [value.pre, value.match, value.post].filter(Boolean).join('')
    : String(value ?? '');
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * 摘录按查询词切分，供界面用 <mark> 高亮命中处（大小写不敏感）。
 * @returns {Array<{text: string, hit: boolean}>}
 */
export function excerptParts(excerpt, query) {
  const text = String(excerpt ?? '');
  const needle = String(query ?? '').trim();
  if (!needle) return text ? [{ text, hit: false }] : [];
  const parts = [];
  const lower = text.toLowerCase();
  const target = needle.toLowerCase();
  let at = 0;
  for (;;) {
    const found = lower.indexOf(target, at);
    if (found < 0) break;
    if (found > at) parts.push({ text: text.slice(at, found), hit: false });
    parts.push({ text: text.slice(found, found + needle.length), hit: true });
    at = found + needle.length;
  }
  if (at < text.length) parts.push({ text: text.slice(at), hit: false });
  return parts;
}
