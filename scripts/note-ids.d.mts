// note-ids.mjs 的 TypeScript 声明。

export declare const ID_PREFIX: 'n-';
export declare const ID_PATTERN: RegExp;

export interface NoteIdInput {
  slug: string;
  content_hash?: string;
}

export interface NoteIdMapShape {
  version: number;
  note_count: number;
  by_slug: Record<string, string>;
  by_id: Record<string, string>;
  hashes: Record<string, string>;
  renamed: Array<{ id: string; from: string; to: string }>;
}

export interface NoteIdStats {
  reused: number;
  inherited: number;
  fresh: number;
  orphans: number;
}

export declare function newIdFor(slug: string, taken?: Set<string>): string;
export declare function buildIdMap(
  notes: NoteIdInput[],
  previous: NoteIdMapShape | null,
): { map: NoteIdMapShape; stats: NoteIdStats };
