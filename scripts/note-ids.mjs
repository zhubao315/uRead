// 笔记公开 ID（note_id）的分配与映射表维护。
//
// 为什么需要它：slug 由 vault 相对路径派生（B1-文学虚构__《书名》-作者），
// 直接进 URL 会变成 percent-encoded 中文长串——不是乱码，但既不可读也不稳定
// （文件改名/挪目录即失效）。note_id 是 `n-` + 16 位十六进制的 ASCII 永久标识：
//
//   - 新笔记按 slug 确定性派生（sha256），同一路径永远得到同一 ID；
//   - 已分配的 ID 持久化在 public/notes/id-map.json，重跑同步绝不漂移；
//   - 文件改名/挪目录：旧 slug 成为孤儿条目，若内容哈希未变（改名通常不改内容）
//     则按哈希继承旧 ID 并记入 renamed 历史（旧 URL 重定向继续有效）；
//   - 改名同时改了内容的极端情况无法自动匹配——按迁移方案人工处理，
//     这里绝不猜测。
//
// 刻意不用 content_hash 当 ID：它随每次内容编辑变化，做永久 URL 会让分享链接失效。

import { createHash } from 'node:crypto';

export const ID_PREFIX = 'n-';
export const ID_PATTERN = /^n-[0-9a-f]{16}$/;

/** 按 slug 确定性派生新 ID；taken 用于极端碰撞时换盐重算（结果仍确定）。 */
export function newIdFor(slug, taken = new Set()) {
  let attempt = 0;
  let id = '';
  do {
    const salt = attempt === 0 ? '' : `#${attempt}`;
    const digest = createHash('sha256').update(`uRead-note-id:${slug}${salt}`).digest('hex');
    id = ID_PREFIX + digest.slice(0, 16);
    attempt += 1;
  } while (taken.has(id));
  return id;
}

/**
 * 为一批笔记分配/继承 note_id，并生成新版映射表。
 *
 * @param notes    [{ slug, content_hash }]（顺序无关，结果只依赖内容）
 * @param previous 上一版 id-map.json 的内容（首次运行为 null）
 * @returns {{ map: object, stats: { reused, inherited, fresh, orphans } }}
 *   map = { version, note_count, by_slug, by_id, hashes, renamed }
 *   - by_slug/by_id 互为反查；hashes 仅供改名继承匹配（客户端不需要）；
 *   - renamed 记录 { id, from, to }，客户端据此重定向历史 URL。
 */
export function buildIdMap(notes, previous) {
  const liveSlugs = new Set(notes.map((note) => note.slug));
  const prevById = previous?.by_id ?? {};
  const prevBySlug = previous?.by_slug ?? {};
  const prevHashes = previous?.hashes ?? {};

  // 孤儿 = 上一版有、这一版路径消失的条目。按内容哈希建索引，供改名继承。
  const orphansByHash = new Map();
  let orphans = 0;
  for (const [id, slug] of Object.entries(prevById)) {
    if (liveSlugs.has(slug)) continue;
    orphans += 1;
    const hash = prevHashes[id];
    if (hash && !orphansByHash.has(hash)) orphansByHash.set(hash, { id, slug });
  }

  const bySlug = {};
  const byId = {};
  const hashes = {};
  const renamed = [];
  const taken = new Set();
  const inheritedIds = new Set();
  const stats = { reused: 0, inherited: 0, fresh: 0, orphans };

  for (const note of notes) {
    let id = '';
    const known = prevBySlug[note.slug];
    if (known && ID_PATTERN.test(known) && !taken.has(known)) {
      id = known;
      stats.reused += 1;
    } else if (note.content_hash) {
      // 改名的笔记：内容没变就继承旧 ID（一版内容只允许继承一次）。
      const orphan = orphansByHash.get(note.content_hash);
      if (orphan && !inheritedIds.has(orphan.id) && !taken.has(orphan.id)) {
        id = orphan.id;
        inheritedIds.add(id);
        renamed.push({ id, from: orphan.slug, to: note.slug });
        stats.inherited += 1;
      }
    }
    if (!id) {
      id = newIdFor(note.slug, taken);
      stats.fresh += 1;
    }
    taken.add(id);
    bySlug[note.slug] = id;
    byId[id] = note.slug;
    if (note.content_hash) hashes[id] = note.content_hash;
  }

  return {
    map: {
      version: 1,
      note_count: notes.length,
      by_slug: bySlug,
      by_id: byId,
      hashes,
      renamed,
    },
    stats,
  };
}
