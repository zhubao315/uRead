// reader-notes.js 的 TypeScript 声明（静态书库脚本，供单测与类型检查使用）。

export interface ReadingHighlight {
  cfi: string;
  text: string;
  createdAt: string;
}

export declare const HIGHLIGHT_STORAGE_PREFIX: string;
export declare const SEARCH_RESULT_LIMIT: number;
export declare const HIGHLIGHT_MAX_TEXT: number;

export declare function highlightKey(bookId: string): string;
export declare function parseHighlights(raw: string | null): ReadingHighlight[];
export declare function serializeHighlights(list: Array<Partial<ReadingHighlight> & { cfi: string }>): string;
export declare function addHighlight(
  list: ReadingHighlight[],
  entry: { cfi: string; text?: string; createdAt?: string },
): ReadingHighlight[];
export declare function removeHighlight(list: ReadingHighlight[], cfi: string): ReadingHighlight[];
export declare function normalizeSearchResults(
  subitems: Array<{ cfi?: string; excerpt?: string | { pre?: string; match?: string; post?: string } }>,
  remaining?: number,
): Array<{ cfi: string; excerpt: string }>;
export declare function excerptParts(excerpt: string, query: string): Array<{ text: string; hit: boolean }>;
