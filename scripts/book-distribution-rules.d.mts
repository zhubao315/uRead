// book-distribution-rules.mjs 的 TypeScript 声明。

export declare const VIOLATIONS: {
  MANIFEST_INVALID: string;
  FROZEN_INVALID: string;
  UNREGISTERED_FILE: string;
  FROZEN_HASH_MISMATCH: string;
  FROZEN_NOT_IN_MANIFEST: string;
  FROZEN_GREW: string;
  UNAPPROVED_IN_CATALOG: string;
};

export interface ManifestBook {
  source_filename?: string;
  published_id?: string;
  approval?: string;
}

export interface FrozenBook {
  published_id?: string;
  source_filename?: string;
  sha256?: string;
}

export interface BookFile {
  name: string;
  sha256: string;
}

export interface CatalogBook {
  id: string;
  source_filename?: string;
  title?: string;
}

export interface DistributionViolation {
  code: string;
  message: string;
}

export interface DistributionStats {
  files: number;
  approved: number;
  pending: number;
  frozen: number;
  catalog: number;
}

export declare function evaluateDistribution(options: {
  manifest?: { books?: ManifestBook[] } | null;
  frozen?: { books?: FrozenBook[] } | null;
  bookFiles?: BookFile[];
  catalog?: CatalogBook[];
  baselineFrozenIds?: string[] | null;
}): { violations: DistributionViolation[]; stats: DistributionStats };
