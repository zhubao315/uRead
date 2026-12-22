// deep-link-routes.mjs 的 TypeScript 声明。

export declare const STATIC_ROUTES: string[];

export declare function buildFallbackRoutes(input: {
  notes: Array<{ slug: string; note_id?: string }>;
  renamed?: Array<{ from: string }>;
  themes?: Array<{ id: string }>;
  booklists?: Array<{ id: string }>;
}): string[];
