/**
 * 状态基线数字块：由产物生成，不许手写漂移。
 *
 * 回归背景：docs/PROJECT-STATUS.md 自称「唯一基线」，页头却长期停在
 * 0.34.5 / 254 个用例 / 1739 篇笔记 / 2 本书库。现在数字块由
 * scripts/project-status.mjs 生成（reconcile-release 刷新），这里核对。
 */
// @vitest-environment node
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import {
  collectStatusFacts,
  isStatusCurrent,
  renderStatusFacts,
  replaceStatusFacts,
  STATUS_FACTS_END,
  STATUS_FACTS_START,
} from '../../scripts/project-status.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const doc = readFileSync(path.join(ROOT, 'docs/PROJECT-STATUS.md'), 'utf8');

describe('状态基线数字块', () => {
  it('文档里的数字与产物一致（不一致就 npm run status:write）', () => {
    expect(isStatusCurrent(doc, collectStatusFacts(ROOT)), 'PROJECT-STATUS 数字块过期').toBe(true);
  });

  it('覆盖版本、内容规模、书库与深链回退，每行都带复核命令', () => {
    const block = renderStatusFacts(collectStatusFacts(ROOT));
    for (const label of ['版本', '公开笔记', '公开栏目', '书库', '深链回退']) {
      const line = block.split('\n').find((row) => row.startsWith(`| ${label} |`));
      expect(line, `缺少 ${label} 行`).toBeDefined();
      expect((line?.match(/`/g) ?? []).length, `${label} 行必须带复核命令`).toBeGreaterThanOrEqual(2);
    }
    expect(block.startsWith(STATUS_FACTS_START)).toBe(true);
    expect(block.endsWith(STATUS_FACTS_END)).toBe(true);
  });

  it('只替换标记块，文档其余部分一字不动', () => {
    const fixture = `# 标题\n\n前文\n\n${STATUS_FACTS_START}\n旧数字\n${STATUS_FACTS_END}\n\n后文\n`;
    const block = renderStatusFacts(collectStatusFacts(ROOT));
    expect(replaceStatusFacts(fixture, block)).toBe(`# 标题\n\n前文\n\n${block}\n\n后文\n`);
  });

  it('缺少标记时显式报错，不静默改文档', () => {
    expect(() => replaceStatusFacts('没有标记', 'x')).toThrow('STATUS:FACTS');
  });

  it('深链回退公式与生成器共用同一实现（防止两处各算一份）', () => {
    const generator = readFileSync(path.join(ROOT, 'scripts/make-fallback-pages.mjs'), 'utf8');
    expect(generator).toContain("from './deep-link-routes.mjs'");
    expect(generator).toContain('buildFallbackRoutes(');
  });
});
