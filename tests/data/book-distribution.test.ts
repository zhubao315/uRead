import { describe, expect, it } from 'vitest';

import type { FrozenBook } from '../../scripts/book-distribution-rules.mjs';
import { evaluateDistribution, VIOLATIONS } from '../../scripts/book-distribution-rules.mjs';

const manifestOf = (books: Array<Record<string, string>>) => ({ version: 1, status: 'DRAFT_AWAITING_OWNER_APPROVAL', books });
const frozenOf = (books: Array<Record<string, string>>) => ({ version: 1, frozen_at: '2026-12-20', books });
const codes = (result: ReturnType<typeof evaluateDistribution>) => result.violations.map((v) => v.code);

describe('book-distribution：电子书分发授权门禁（fail-closed）', () => {
  it('全部 approved：无违规', () => {
    const result = evaluateDistribution({
      manifest: manifestOf([{ source_filename: 'a.epub', published_id: 'aaa1', approval: 'approved' }]),
      frozen: frozenOf([]),
      bookFiles: [{ name: 'a.epub', sha256: 'h1' }],
      catalog: [{ id: 'aaa1', source_filename: 'a.epub', title: 'A' }],
    });
    expect(result.violations).toEqual([]);
    expect(result.stats).toMatchObject({ files: 1, approved: 1, pending: 0, frozen: 0, catalog: 1 });
  });

  it('pending + 遗产冻结且哈希一致：无违规（2026-12-20 治理时的线上现状）', () => {
    const result = evaluateDistribution({
      manifest: manifestOf([{ source_filename: 'a.epub', published_id: 'aaa1', approval: 'pending' }]),
      frozen: frozenOf([{ source_filename: 'a.epub', published_id: 'aaa1', sha256: 'h1' }]),
      bookFiles: [{ name: 'a.epub', sha256: 'h1' }],
      catalog: [{ id: 'aaa1', source_filename: 'a.epub', title: 'A' }],
    });
    expect(result.violations).toEqual([]);
  });

  it('磁盘文件两份清单都没有：UNREGISTERED_FILE', () => {
    const result = evaluateDistribution({
      manifest: manifestOf([]),
      frozen: frozenOf([]),
      bookFiles: [{ name: 'new-book.epub', sha256: 'hx' }],
      catalog: [],
    });
    expect(codes(result)).toContain(VIOLATIONS.UNREGISTERED_FILE);
  });

  it('冻结书内容被换（哈希不一致）：FROZEN_HASH_MISMATCH', () => {
    const result = evaluateDistribution({
      manifest: manifestOf([{ source_filename: 'a.epub', published_id: 'aaa1', approval: 'pending' }]),
      frozen: frozenOf([{ source_filename: 'a.epub', published_id: 'aaa1', sha256: 'old' }]),
      bookFiles: [{ name: 'a.epub', sha256: 'new' }],
      catalog: [],
    });
    expect(codes(result)).toContain(VIOLATIONS.FROZEN_HASH_MISMATCH);
  });

  it('冻结了清单外的书：FROZEN_NOT_IN_MANIFEST', () => {
    const result = evaluateDistribution({
      manifest: manifestOf([]),
      frozen: frozenOf([{ source_filename: 'ghost.epub', published_id: 'ghost', sha256: 'h' }]),
      bookFiles: [],
      catalog: [],
    });
    expect(codes(result)).toContain(VIOLATIONS.FROZEN_NOT_IN_MANIFEST);
  });

  it('增长守卫：冻结清单出现基线之外的新条目 → FROZEN_GREW；缩小 → 通过', () => {
    const names = ['a.epub', 'b.epub'];
    const ids = ['aaa1', 'bbb2'];
    const manifest = manifestOf(names.map((source_filename, i) => ({ source_filename, published_id: ids[i], approval: 'pending' })));
    const frozen = frozenOf(names.map((source_filename, i) => ({ source_filename, published_id: ids[i], sha256: `h${i}` })));
    const grown = evaluateDistribution({ manifest, frozen, bookFiles: [], baselineFrozenIds: ['aaa1'] });
    expect(codes(grown)).toContain(VIOLATIONS.FROZEN_GREW);

    const shrunk = evaluateDistribution({ manifest, frozen, bookFiles: [], baselineFrozenIds: ['aaa1', 'bbb2', 'ccc3'] });
    expect(shrunk.violations).toEqual([]);
  });

  it('产物含未授权书：UNAPPROVED_IN_CATALOG；approved 或冻结一致则通过', () => {
    const bad = evaluateDistribution({
      manifest: manifestOf([{ source_filename: 'a.epub', published_id: 'aaa1', approval: 'pending' }]),
      frozen: frozenOf([]),
      bookFiles: [],
      catalog: [{ id: 'aaa1', source_filename: 'a.epub', title: 'A' }],
    });
    expect(codes(bad)).toContain(VIOLATIONS.UNAPPROVED_IN_CATALOG);

    const good = evaluateDistribution({
      manifest: manifestOf([{ source_filename: 'a.epub', published_id: 'aaa1', approval: 'pending' }]),
      frozen: frozenOf([{ source_filename: 'a.epub', published_id: 'aaa1', sha256: 'h1' }]),
      bookFiles: [{ name: 'a.epub', sha256: 'h1' }],
      catalog: [{ id: 'aaa1', source_filename: 'a.epub', title: 'A' }],
    });
    expect(good.violations).toEqual([]);
  });

  it('清单缺失/损坏：MANIFEST_MISSING_OR_INVALID 与 FROZEN_MISSING_OR_INVALID', () => {
    const brokenFrozen = { books: 'not-an-array' } as unknown as { books?: FrozenBook[] };
    const result = evaluateDistribution({ manifest: null, frozen: brokenFrozen, bookFiles: [] });
    expect(codes(result)).toContain(VIOLATIONS.MANIFEST_INVALID);
    expect(codes(result)).toContain(VIOLATIONS.FROZEN_INVALID);
  });

  it('真实形状回归：5 本 pending + 5 本冻结（哈希一致）+ 产物 5 本 → 无违规', () => {
    const names = ['甲.epub', '乙.epub', '丙.epub', '丁.epub', '戊.epub'];
    const ids = ['i1', 'i2', 'i3', 'i4', 'i5'];
    const result = evaluateDistribution({
      manifest: manifestOf(names.map((source_filename, i) => ({ source_filename, published_id: ids[i], approval: 'pending' }))),
      frozen: frozenOf(names.map((source_filename, i) => ({ source_filename, published_id: ids[i], sha256: `h${i}` }))),
      bookFiles: names.map((name, i) => ({ name, sha256: `h${i}` })),
      catalog: names.map((source_filename, i) => ({ id: ids[i], source_filename, title: `书${i}` })),
      baselineFrozenIds: [...ids],
    });
    expect(result.violations).toEqual([]);
    expect(result.stats.frozen).toBe(5);
  });
});
