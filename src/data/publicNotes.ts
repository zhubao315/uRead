/**
 * 公开阅读笔记的浏览器侧取数。
 *
 * 与本地优先的 IndexedDB 仓储**刻意分开**：公开笔记是构建期生成的只读产物，
 * 不进那 8 个 store（进第 9 个会破坏备份口径与「清空 8 类」的既有断言）。
 *
 * 刷新链路：每 30 秒读一次 manifest.json（带 cache:'no-store'），
 * 只有 version 变了才重新拉 notes.json。页面上有人正在读时不会被静默换掉正文——
 * 回调拿到新数据后由视图自己提示「已更新」，必要时才重渲染。
 */

import { SITE_BASE } from '../config';
import { NOTE_ALIASES } from './noteAliases';

export interface PublicNoteRef {
  path: string;
  sha: string;
  url: string;
}

export interface PublicNote {
  slug: string;
  /** 永久公开 ID（/read/n-<note_id>）。旧产物可能没有；空串表示未分配。 */
  note_id?: string;
  title: string;
  author: string;
  category: string;
  created: string;
  updated: string;
  source: string;
  status: string;
  tags: string[];
  aliases: string[];
  body: string;
  source_ref: PublicNoteRef;
  content_hash: string;
  audio: boolean;
}

export interface NotesManifest {
  version: string;
  generated_at: string;
  note_count: number;
  audio_count: number;
  source: string;
  repo: string;
  branch: string;
  note_path: string;
}

export interface PublicNotesResult {
  available: boolean;
  notes: PublicNote[];
  manifest: NotesManifest | null;
  error: string;
}

const URLS = {
  manifest: `${SITE_BASE}notes/manifest.json`,
  notes: `${SITE_BASE}notes/notes.json`,
};

export async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`${response.status} ${url}`);
  }
  return (await response.json()) as T;
}

/** 取一次完整快照。产物不存在时返回 available:false，不把「没同步过」说成「出错」。 */
export async function loadPublicNotes(): Promise<PublicNotesResult> {
  try {
    const manifest = await getJson<NotesManifest>(`${URLS.manifest}?t=${Date.now()}`);
    const notes = await getJson<PublicNote[]>(`${URLS.notes}?v=${encodeURIComponent(manifest.version)}`);
    return { available: true, notes, manifest, error: '' };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const missing = message.startsWith('404');
    return {
      available: false,
      notes: [],
      manifest: null,
      error: missing ? '尚未生成公开笔记' : `读取公开笔记失败：${message}`,
    };
  }
}

/**
 * 轮询 manifest。返回停止函数；组件卸载时必须调用，否则切页面仍在打网络。
 * 判据是 version 变化，不是「又拉了一次」——同一版本不回调，避免无意义的重渲染。
 *
 * 版本变化后重拉的是轻量索引（loadNoteIndexResult，~1.9MB），不是 26MB 的
 * notes.json——列表/搜索只用索引字段，全文按需在详情页单篇加载。
 */
export function watchPublicNotes(
  currentVersion: string,
  onChange: (result: PublicNotesResult) => void,
  intervalMs = 30_000,
): () => void {
  let stopped = false;
  let busy = false;
  const tick = async () => {
    if (stopped || busy) {
      return;
    }
    busy = true;
    try {
      const manifest = await getJson<NotesManifest>(`${URLS.manifest}?t=${Date.now()}`);
      if (!stopped && manifest.version !== currentVersion) {
        currentVersion = manifest.version;
        onChange(await loadNoteIndexResult());
      }
    } catch {
      // 轮询失败不打扰正在阅读的人；下次再试。显式刷新由用户自己点。
    } finally {
      busy = false;
    }
  };
  const timer = setInterval(() => void tick(), intervalMs);
  const onVisible = () => {
    if (document.visibilityState === 'visible') {
      void tick();
    }
  };
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    stopped = true;
    clearInterval(timer);
    document.removeEventListener('visibilitychange', onVisible);
  };
}

/**
 * 反向链接索引：目标 slug → 引用它的 slug 列表（sync-notes 生成 backlinks.json）。
 * 详情页展示「被哪些笔记引用」——知识网络的回头路，模块级缓存只拉一次。
 */
let backlinksPromise: Promise<Record<string, string[]>> | null = null;
export function loadBacklinks(): Promise<Record<string, string[]>> {
  backlinksPromise ??= getJson<{ links?: Record<string, string[]> }>(`${SITE_BASE}notes/backlinks.json`)
    .then((data) => data.links ?? {})
    .catch((error) => {
      backlinksPromise = null;
      throw error;
    });
  return backlinksPromise;
}

/**
 * 全文搜索索引：slug → 去语法纯文本（sync-notes 生成的 search-text.json）。
 * 首次调用才下载，模块级缓存——只有真正搜索的人为它付流量。
 *
 * 传输实测 ~9MB（gzip），所以两件事都必须做：
 *   1. URL 带清单版本：同步后版本变 → URL 变 → 必然重取；版本不变 →
 *      浏览器 HTTP 缓存直接命中，重复访客不再重付 9MB；
 *   2. 调用方尽早触发（聚焦搜索框即预取），别等用户敲完第一个字才干等。
 */
let searchTextPromise: Promise<Record<string, string>> | null = null;
export function loadSearchText(
  priority: 'high' | 'low' | 'auto' = 'auto',
  version = '',
): Promise<Record<string, string>> {
  searchTextPromise ??= (async () => {
    const url = version
      ? `${SITE_BASE}notes/search-text.json?v=${encodeURIComponent(version)}`
      : `${SITE_BASE}notes/search-text.json`;
    const response = await fetch(url, { cache: version ? 'default' : 'no-store', priority });
    if (!response.ok) throw new Error(`${response.status} search-text.json`);
    const data = (await response.json()) as { entries?: Record<string, string> } | Record<string, string>;
    return (data as { entries?: Record<string, string> }).entries ?? (data as Record<string, string>);
  })().catch((error) => {
    // 加载失败不缓存失败结果：下次输入关键词可以再试。
    searchTextPromise = null;
    throw error;
  });
  return searchTextPromise;
}

/** 仅供测试：清空模块级缓存，避免跨用例串扰（生产代码不调用）。 */
export function resetSearchTextCache(): void {
  searchTextPromise = null;
}

/**
 * 正文搜索：标题、别名、标签、正文都算，空格分词取 AND。
 * searchText 到位前用摘要兜底（body 字段此时是 excerpt），到位后是全文。
 */
export function filterNotes(
  notes: PublicNote[],
  query: string,
  searchText?: Record<string, string> | null,
): PublicNote[] {
  const words = query.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return notes;
  }
  const haystack = (note: PublicNote) =>
    [note.title, note.author, ...note.aliases, ...note.tags, searchText?.[note.slug] ?? note.body].join('\n').toLowerCase();
  return notes.filter((note) => {
    const text = haystack(note);
    return words.every((word) => text.includes(word.toLowerCase()));
  });
}

export interface NoteIndexItem {
  slug: string;
  note_id?: string;
  title: string;
  author: string;
  category: string;
  updated: string;
  tags: string[];
  aliases: string[];
  excerpt: string;
  audio: boolean;
  content_hash: string;
  source_path: string;
}

/** 轻量索引：首页 / 继续阅读 / 列表首屏用，避免下载整份正文。 */
export async function loadNoteIndex(priority: 'high' | 'low' | 'auto' = 'auto'): Promise<NoteIndexItem[]> {
  const response = await fetch(`${SITE_BASE}notes/index.json`, { cache: 'no-store', priority });
  if (!response.ok) throw new Error(`${response.status} notes/index.json`);
  const items = (await response.json()) as NoteIndexItem[];
  // 老产物的 index.json 可能还没有 note_id；用 id-map.json 兜底（失败则保持原样）。
  if (items.length > 0 && !items[0].note_id) {
    try {
      const { loadNoteIdMap } = await import('./noteRoutes');
      const map = await loadNoteIdMap();
      if (map) {
        for (const item of items) {
          item.note_id = map.by_slug[item.slug] ?? '';
        }
      }
    } catch {
      // 索引照常用，链接退回 slug 地址。
    }
  }
  return items;
}

/** 列表用的轻量结果：正文以摘要代替，用于标题/标签/摘要筛选，不再下载 22MB 全文。 */
export async function loadNoteIndexResult(): Promise<PublicNotesResult> {
  const manifest = await getJson<NotesManifest>(`${URLS.manifest}?t=${Date.now()}`);
  const items = await loadNoteIndex();
  const notes: PublicNote[] = items.map((item) => ({
    slug: item.slug,
    note_id: item.note_id ?? '',
    title: item.title,
    author: item.author,
    category: item.category,
    created: '',
    updated: item.updated,
    source: '',
    status: '',
    tags: item.tags,
    aliases: item.aliases,
    body: item.excerpt,
    source_ref: { path: item.source_path, sha: '', url: '' },
    content_hash: item.content_hash,
    audio: item.audio,
  }));
  return { available: true, notes, manifest, error: '' };
}

/**
 * 单篇按需加载。param 既可以是永久 ID（n-xxxx，推荐），
 * 也可以是旧地址的 slug / ASCII 别名（经 id-map 换算，兼容历史链接）。
 */
export async function loadNoteDetail(param: string): Promise<PublicNote | null> {
  const { resolveNoteId, slugForNoteId } = await import('./noteRoutes');
  let slug = param;
  if (/^n-[0-9a-f]{16}$/.test(param)) {
    slug = await slugForNoteId(param);
    if (!slug) return null;
  } else {
    const id = await resolveNoteId(param);
    if (id) {
      const mapped = await slugForNoteId(id);
      if (mapped) slug = mapped;
    }
  }
  const slugs = await getJson<Record<string, string>>(`${SITE_BASE}notes/slugs.json`);
  // ASCII 别名先还原成真实 slug；未命中的别名不会伪造内容。
  const realSlug = slugs[slug] ? slug : (NOTE_ALIASES[slug] ?? '');
  const hash = slugs[realSlug];
  if (!hash) return null;
  return getJson<PublicNote>(`${SITE_BASE}notes/detail/${encodeURIComponent(hash)}.json`);
}
