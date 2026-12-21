// own-book-cta.mjs 的 TypeScript 声明。

export declare const OWN_BOOK_PLACEHOLDER: {
  landing: string;
  reader: string;
  empty: string;
};

export interface OwnBookCtaEntry {
  slug?: string;
  title?: string;
  direction?: string;
  landingUrl?: string;
  readerId?: string;
}

export interface OwnBookCta {
  title: string;
  direction: string;
  landing?: string;
  readerId?: string;
  placeholders: string[];
}

export declare function resolveOwnBookCta(
  entry: OwnBookCtaEntry,
  options?: { readerAvailable?: boolean },
): OwnBookCta;
