/**
 * 书稿 CTA 的解析与占位规则（纯函数，无 IO，应用与静态生成器共用）。
 *
 * 唯一原则：只渲染真实存在的目标。链接缺失或目标不可用时，输出诚实的占位文字，
 * 绝不拼出看起来能点、实际是死链的地址（与 SUPPORT_URL 空则不渲染同一纪律）。
 */

export const OWN_BOOK_PLACEHOLDER = {
  landing: '书稿落地页整理中',
  reader: '在线阅读整理中',
  empty: '书稿链接整理中',
};

const HTTP_URL = /^https?:\/\//i;
/** 在线阅读器 book id：现有四本都是 12 位小写十六进制。 */
const READER_ID = /^[0-9a-f]{12}$/;

/**
 * @param {{slug?: string, title?: string, direction?: string, landingUrl?: string, readerId?: string}} entry
 * @param {{readerAvailable?: boolean}} [options]
 *   readerAvailable=false：书库目录里没有这本书，在线阅读渲染占位而不是死链；
 *   不传表示无法核对（应用端没有目录数据），有合法 id 就照常给出链接。
 * @returns {{title: string, direction: string, landing?: string, readerId?: string, placeholders: string[]}}
 */
export function resolveOwnBookCta(entry, options = {}) {
  const landing = HTTP_URL.test(String(entry.landingUrl ?? '')) ? entry.landingUrl : undefined;
  const hasReaderId = READER_ID.test(String(entry.readerId ?? ''));
  const readerAvailable = options.readerAvailable !== false;
  const readerId = hasReaderId && readerAvailable ? entry.readerId : undefined;

  const placeholders = [];
  if (!landing && !readerId) placeholders.push(OWN_BOOK_PLACEHOLDER.empty);
  else {
    if (!landing) placeholders.push(OWN_BOOK_PLACEHOLDER.landing);
    if (!readerId) placeholders.push(OWN_BOOK_PLACEHOLDER.reader);
  }

  return {
    title: String(entry.title ?? ''),
    direction: String(entry.direction ?? ''),
    landing,
    readerId,
    placeholders,
  };
}
