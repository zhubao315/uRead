// feed-lib.mjs 的 TypeScript 声明。

export declare const FEED_NOTE_LIMIT: number;

export interface FeedNote {
  slug: string;
  note_id?: string;
  title: string;
  tags?: string[];
  updated?: string;
  excerpt?: string;
}

export declare function notePath(note: Pick<FeedNote, 'slug' | 'note_id'>): string;

export declare function rfc822(value: string): string;

export declare function latestFeedNotes(notes: FeedNote[], limit?: number): FeedNote[];

export declare function buildRssFeed(options: { site: string; notes: FeedNote[]; limit?: number }): string;

export declare function buildJsonFeed(options: { site: string; notes: FeedNote[]; limit?: number }): string;
