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
