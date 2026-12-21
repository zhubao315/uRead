import type { PublicList } from '../data/publicLists';

/** 笔记被哪些书单/主题收录（「读完之后」转化位的反查结果）。 */
export interface ContainingList {
  id: string;
  kind: 'theme' | 'booklist';
  title: string;
}

/**
 * 反查一篇笔记被哪些书单/主题收录。
 *
 * 匹配顺序：优先永久 note_id（改名/换 slug 不失联），旧产物缺 note_id 时退回 slug。
 * 数据防御：books 缺失或不是数组的条目直接跳过——宁可不显示，不因脏数据炸页面。
 * 不做模糊匹配：收录关系必须真实存在，反查不到就安静缺席。
 */
export function containingLists(
  note: { slug: string; note_id?: string },
  lists: { themes: PublicList[]; booklists: PublicList[] },
): ContainingList[] {
  const matches = (list: PublicList): boolean => (Array.isArray(list.books) ? list.books : []).some(
    (book) => (note.note_id && book.note_id === note.note_id) || book.note_slug === note.slug,
  );
  const booklists = lists.booklists
    .filter(matches)
    .map((list) => ({ id: list.id, kind: 'booklist' as const, title: list.title }));
  const themes = lists.themes
    .filter(matches)
    .map((list) => ({ id: list.id, kind: 'theme' as const, title: list.title }));
  return [...booklists, ...themes];
}
