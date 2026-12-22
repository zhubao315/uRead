// media-optimizer.mjs 的 TypeScript 声明。

export interface MediaBudget {
  maxLongSide: number;
  jpegQuality: number;
  webpQuality: number;
  totalBytes: number;
  maxFileBytes: number;
}

export declare const MEDIA_BUDGET: MediaBudget;

export declare function planImage(
  image: { width: number; height: number },
  budget?: MediaBudget,
): { action: 'keep' } | { action: 'resize'; targetLongSide: number };

export declare function mediaBudgetViolations(
  files: Array<{ path: string; bytes: number }>,
  budget?: MediaBudget,
): string[];

export declare function listMediaFiles(dir: string): string[];
