import type { PublishPolicy } from './publish-policy';

export interface EnforceOptions {
  notesDir: string;
  audioDir: string;
  policy: PublishPolicy;
  dryRun?: boolean;
}
export interface RemovedEntry {
  slug: string;
  content_hash: string;
  audio: boolean;
}
export interface EnforceResult {
  mode: string;
  applied: boolean;
  dryRun?: boolean;
  reason?: string;
  removed: RemovedEntry[];
  kept: number;
  total?: number;
  noop?: boolean;
}
export function enforcePolicy(opts: EnforceOptions): Promise<EnforceResult>;

export interface PolicyPreview {
  mode: string;
  total: number;
  wouldRemove: string[];
}
export function previewPolicy(opts: { notesDir: string; policy: PublishPolicy }): Promise<PolicyPreview>;
