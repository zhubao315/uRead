/**
 * 笔记公开路由（/read/n-<note_id>）的解析与旧地址兼容。
 *
 * 三层寻址，全部只读构建期产物，不依赖服务器重写规则：
 *   1. /read/n-<id>               —— 永久地址（新分享一律用这个）
 *   2. /read/<slug 或别名>        —— 旧地址：中文 slug、历史 slug、
 *                                    NOTE_ALIASES 别名。加载 id-map.json 后
 *                                    在详情页 Replace 跳转到新地址。
 *   3. 都不认识                   —— 交给 NotFound。
 *
 * id-map.json 由 scripts/sync-notes.mjs 生成并随产物提交：
 * by_id → slug 用于直接命中；by_slug 用于旧地址迁移；renamed 保留改名历史。
 */

import { NOTE_ALIASES } from './noteAliases';
import { getJson } from './publicNotes';

export interface NoteIdMap {
  version?: number;
  note_count?: number;
  by_slug: Record<string, string>;
  by_id: Record<string, string>;
  renamed?: Array<{ id: string; from: string; to: string }>;
}

export const NOTE_ID_RE = /^n-[0-9a-f]{16}$/;

let mapPromise: Promise<NoteIdMap | null> | null = null;

/** 加载（并缓存）ID 映射表；产物缺失或形状不对时返回 null，旧地址按 slug 直接降级。 */
export function loadNoteIdMap(): Promise<NoteIdMap | null> {
  mapPromise ??= getJson<Partial<NoteIdMap> | null>(`${import.meta.env.BASE_URL}notes/id-map.json`)
    .then((map) => (map && map.by_slug && map.by_id ? (map as NoteIdMap) : null))
    .catch(() => null);
  return mapPromise;
}

/** URL 参数 → 永久 note_id；无法解析时返回 ''。 */
export async function resolveNoteId(param: string): Promise<string> {
  if (NOTE_ID_RE.test(param)) return param;
  const map = await loadNoteIdMap();
  if (!map) return '';
  const direct = map.by_slug[NOTE_ALIASES[param] ?? param];
  if (direct) return direct;
  // 改名历史：旧 slug 不再占用 by_slug，但分享出去的旧地址必须继续有效。
  const renamed = map.renamed?.find((entry) => entry.from === (NOTE_ALIASES[param] ?? param));
  return renamed?.id ?? '';
}

/** 反查：note_id → slug（渲染详情需要完整记录）。 */
export async function slugForNoteId(id: string): Promise<string> {
  const map = await loadNoteIdMap();
  return map?.by_id[id] ?? '';
}

/** 旧地址的规范跳转目标；没有永久 ID 时返回 ''。 */
export async function canonicalPathForLegacy(param: string): Promise<string> {
  const id = await resolveNoteId(param);
  return id ? `/read/${id}` : '';
}

/**
 * 笔记链接的统一生成：有永久 ID 用 /read/n-xxx，没有（旧产物）退回 slug。
 * 所有站内链接都走这里，保证「分享即永久地址」。
 */
export function noteHref(slug: string, noteId?: string): string {
  const key = noteId && NOTE_ID_RE.test(noteId) ? noteId : slug;
  return `/read/${encodeURIComponent(key)}`;
}
