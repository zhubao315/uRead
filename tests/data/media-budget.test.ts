/** 媒体资产：尺寸计划幂等性 + 体积预算（含仓库真实媒体）。 */
// @vitest-environment node
import { statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { listMediaFiles, mediaBudgetViolations, planImage, MEDIA_BUDGET } from '../../scripts/media-optimizer.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

describe('媒体尺寸计划', () => {
  it('长边超限才缩放，尺寸达标保持不动（重复运行幂等）', () => {
    expect(planImage({ width: 800, height: 1200 })).toEqual({ action: 'resize', targetLongSide: 800 });
    expect(planImage({ width: 800, height: 800 })).toEqual({ action: 'keep' });
    expect(planImage({ width: 400, height: 300 })).toEqual({ action: 'keep' });
    expect(planImage({ width: 0, height: 0 })).toEqual({ action: 'keep' });
  });
});

describe('媒体体积预算', () => {
  const budget = { ...MEDIA_BUDGET, totalBytes: 1000, maxFileBytes: 400 };

  it('总体积与单文件超标都逐条报出，达标时为空', () => {
    expect(mediaBudgetViolations([{ path: 'a.jpg', bytes: 300 }, { path: 'b.jpg', bytes: 300 }], budget)).toEqual([]);
    const violations = mediaBudgetViolations([{ path: 'a.jpg', bytes: 500 }, { path: 'b.jpg', bytes: 600 }], budget);
    expect(violations.join('\n')).toContain('a.jpg');
    expect(violations.join('\n')).toContain('媒体总体积');
  });

  it('仓库里的真实媒体在预算内（超标就运行 npm run media:optimize）', () => {
    const files = listMediaFiles(path.join(ROOT, 'public/media'))
      .map((file) => ({ path: path.relative(ROOT, file), bytes: statSync(file).size }));
    expect(files.length).toBeGreaterThan(1000);
    expect(mediaBudgetViolations(files)).toEqual([]);
  });
});
