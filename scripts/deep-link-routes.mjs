/**
 * 深链回退路由的唯一公式：make-fallback-pages 用它生成页面，
 * 状态基线核对它算出的条数——两处不再各写一份。
 */

export const STATIC_ROUTES = [
  'library', 'notes', 'booklists', 'cards', 'search', 'find', 'read', 'reader',
  'workspace', 'workspace/booklists', 'themes', 'lists',
];

/**
 * @param {{
 *   notes: Array<{slug: string, note_id?: string}>,
 *   renamed?: Array<{from: string}>,
 *   themes?: Array<{id: string}>,
 *   booklists?: Array<{id: string}>,
 * }} input
 * @returns {string[]} 路由清单（与生成器写入的目录一一对应，顺序稳定）
 */
export function buildFallbackRoutes({ notes, renamed = [], themes = [], booklists = [] }) {
  return [
    ...STATIC_ROUTES,
    ...notes.map((note) => `read/${note.note_id || note.slug}`),
    // 旧中文 slug 地址已有外部分享，fallback 页继续保留。
    ...notes.filter((note) => note.note_id && note.slug !== note.note_id).map((note) => `read/${note.slug}`),
    // 改名历史里的旧地址同样保留 fallback。
    ...renamed.map((entry) => `read/${entry.from}`),
    ...themes.flatMap((theme) => [`themes/${theme.id}`, `booklists/${theme.id}`]),
    ...booklists.flatMap((list) => [`lists/${list.id}`, `booklists/${list.id}`]),
  ];
}
