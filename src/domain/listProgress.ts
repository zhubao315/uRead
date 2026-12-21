/**
 * 书单阅读进度：本机 localStorage 记账，不建账号、不上服务器。
 *
 * 为什么放浏览器本地：进度是「我读到哪了」的私人数据，属于用户设备；
 * 静态站没有账号体系，为 160 本书的勾选建后端是本末倒置。
 * 清缓存会丢——这是本地优先的诚实代价，UI 上不承诺跨设备同步。
 */

const KEY_PREFIX = 'uread:list-progress:';

const keyFor = (listId: string) => `${KEY_PREFIX}${listId}`;

/** 某份书单已读的书名列表。存储损坏时当空处理，不把坏数据传染给 UI。 */
export function loadReadBooks(listId: string): string[] {
  try {
    const raw = localStorage.getItem(keyFor(listId));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

/** 切换一本书记为已读/未读，返回最新列表（调用方直接 setState）。 */
export function toggleReadBook(listId: string, bookName: string): string[] {
  const current = loadReadBooks(listId);
  const next = current.includes(bookName)
    ? current.filter((name) => name !== bookName)
    : [...current, bookName];
  try {
    localStorage.setItem(keyFor(listId), JSON.stringify(next));
  } catch {
    // 隐私模式写不进：本次会话内 UI 状态仍然正确，只是不落盘。
  }
  return next;
}

/** 进度文案：已读 x / y。y 为 0 时不给除零画面。 */
export function progressLabel(readCount: number, totalCount: number): string {
  if (totalCount <= 0) return '暂无书目';
  return `已读 ${readCount} / ${totalCount}`;
}

/** 书单中枢「接着读」区块的摘要：只含有真实本机进度的清单。 */
export interface ListProgressSummary {
  id: string;
  kind: 'theme' | 'booklist';
  title: string;
  readCount: number;
  totalCount: number;
}

/**
 * 从全部清单里反查有进度的书单：进度只认当前清单里仍存在的书
 * （书改名/移除后旧勾选不虚增分子）；零进度不入列——没有就不显示，不编造。
 * 排序：已读比例降序、再按已读数降序——「快读完的」排最前。
 */
export function inProgressLists(lists: Array<{ id: string; kind: 'theme' | 'booklist'; title: string; books: Array<{ name: string }> }>): ListProgressSummary[] {
  const summaries = lists.flatMap((list) => {
    const names = new Set(list.books.map((book) => book.name));
    const readCount = loadReadBooks(list.id).filter((name) => names.has(name)).length;
    if (readCount === 0) return [];
    return [{ id: list.id, kind: list.kind, title: list.title, readCount, totalCount: list.books.length }];
  });
  return summaries.sort((a, b) =>
    b.readCount / Math.max(b.totalCount, 1) - a.readCount / Math.max(a.totalCount, 1)
    || b.readCount - a.readCount);
}
