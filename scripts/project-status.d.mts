// project-status.mjs 的 TypeScript 声明。

export interface StatusFacts {
  version: string;
  noteCount: number;
  audioCount: number;
  themeCount: number;
  booklistCount: number;
  libraryCount: number;
  approvedCount: number;
  frozenCount: number;
  fallbackRouteCount: number;
}

export declare const STATUS_FACTS_START: string;
export declare const STATUS_FACTS_END: string;

export declare function renderStatusFacts(facts: StatusFacts): string;
export declare function replaceStatusFacts(markdown: string, block: string): string;
export declare function isStatusCurrent(markdown: string, facts: StatusFacts): boolean;
export declare function collectStatusFacts(root?: string): StatusFacts;
