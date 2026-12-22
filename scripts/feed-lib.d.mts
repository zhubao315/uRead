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

export interface FeedOptions {
  site: string;
  notes: FeedNote[];
  limit?: number;
  title?: string;
  description?: string;
  homeUrl?: string;
  feedUrl?: string;
}

export declare function notePath(note: Pick<FeedNote, 'slug' | 'note_id'>): string;

export declare function rfc822(value: string): string;

export declare function latestFeedNotes(notes: FeedNote[], limit?: number): FeedNote[];

export declare function buildRssFeed(options: FeedOptions): string;

export declare function buildJsonFeed(options: FeedOptions): string;

export declare function collectionFeedNotes(
  notes: FeedNote[],
  collection: { books?: Array<{ note_slug?: string; note_id?: string }> },
): FeedNote[];
