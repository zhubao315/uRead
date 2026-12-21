import React from 'react';

import { ownBookBySlug } from '../data/ownBooks';
import { resolveOwnBookCta } from '../domain/own-book-cta.mjs';

/**
 * 公开笔记页的作者书稿 CTA。
 *
 * 数据来自 own-books.json 单一来源；目标缺失时显示占位文字而不是假链接
 * （占位规则在 own-book-cta.mjs，静态书籍页共用同一份）。
 */
const OwnBookCta: React.FC<{ slug: string }> = ({ slug }) => {
  const book = ownBookBySlug[slug];
  if (!book) return null;
  const cta = resolveOwnBookCta(book);
  return (
    <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3">
      <p className="text-xs font-semibold text-emerald-800">
        作者书稿{cta.direction ? ` · ${cta.direction}` : ''}
      </p>
      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {cta.landing ? (
          <a href={cta.landing} target="_blank" rel="noreferrer" className="text-emerald-700 hover:underline">
            主站书稿落地页 ↗
          </a>
        ) : null}
        {cta.readerId ? (
          <a href={book.readerUrl} target="_blank" rel="noreferrer" className="text-emerald-700 hover:underline">
            在线阅读全书 ↗
          </a>
        ) : null}
        {cta.placeholders.map((text) => (
          <span key={text} className="text-emerald-700/70">{text}</span>
        ))}
        <span className="text-emerald-700">{cta.title}</span>
      </div>
    </div>
  );
};

export default OwnBookCta;
