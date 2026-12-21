// llms-txt-lib.mjs 的 TypeScript 声明。

export declare const LLMS_NOTE_LIMIT: number;
export declare const LLMS_BOOK_LIMIT: number;

export interface LlmsNote {
  slug: string;
  note_id?: string;
  title: string;
  author?: string;
  category?: string;
  updated?: string;
  excerpt?: string;
}

export interface LlmsCollection {
  id: string;
  title: string;
  description?: string;
  book_count?: number;
  books?: unknown[];
}

export interface LlmsBook {
  id: string;
  title: string;
  author?: string;
  note_count?: number;
}

export declare function buildLlmsTxt(input: {
  site: string;
  notes?: LlmsNote[];
  themes?: LlmsCollection[];
  lists?: LlmsCollection[];
  books?: LlmsBook[];
}): string;
