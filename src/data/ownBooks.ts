/**
 * 四部自著书稿：uRead 笔记 slug → 主站落地页 / 在线阅读器。
 *
 * 数据唯一来源是同目录的 own-books.json（静态书籍页生成器也读它），这里只做
 * 类型化与派生的阅读器 URL，不再维护第二份书单。
 * 用途：在公开读书笔记页给出反向入口，形成「主站书稿 ↔ uRead 阅读器 ↔ uRead 笔记」的双向引用。
 * 不修改发布策略、不触碰 publishing/approved-baseline.json、不新增公开内容。
 * 书稿状态以作者公开信息为准；无出版社、ISBN 或发行时间，不写「已出版」。
 */

import ownBooksData from './own-books.json';

const PORTFOLIO = 'https://zhubao315.github.io';
const READER = `${PORTFOLIO}/uRead/books/reader.html?id=`;

export type OwnBookDirection = 'THINK' | 'CREATE';

interface OwnBookRecord {
  slug: string;
  title: string;
  direction: OwnBookDirection;
  landingUrl: string;
  readerId: string;
}

export interface OwnBookLink extends OwnBookRecord {
  /** 在线阅读器完整地址；readerId 为空时为空串（CTA 渲染占位，不拼死链）。 */
  readerUrl: string;
}

export const ownBooks: OwnBookLink[] = (ownBooksData.books as OwnBookRecord[]).map((book) => ({
  ...book,
  readerUrl: book.readerId ? `${READER}${book.readerId}` : '',
}));

export const ownBookBySlug: Record<string, OwnBookLink> = Object.fromEntries(
  ownBooks.map((book) => [book.slug, book]),
);
