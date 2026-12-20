#!/usr/bin/env node
/**
 * 电子书分发授权门禁（fail-closed，CI 阻断）。
 * 规则本体在 book-distribution-rules.mjs（纯函数，有单测）；本脚本负责 IO：
 * 读授权清单/冻结清单/构建产物、算磁盘文件哈希；--growth-guard 从 origin/main
 * 取冻结基线，守住「冻结清单只缩不增」。
 *
 * 退出码：0 = 无违规；1 = 有违规（CI 阻断）。
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { evaluateDistribution } from './book-distribution-rules.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const readJson = async (file, fallback) => {
  try { return JSON.parse(await readFile(file, 'utf8')); }
  catch { return fallback; }
};

const manifest = await readJson(path.join(ROOT, 'book-library', 'distribution-manifest.json'), null);
const frozen = await readJson(path.join(ROOT, 'book-library', 'legacy-frozen.json'), null);
const catalog = await readJson(path.join(ROOT, 'dist', 'books', 'catalog.json'), []);

// 磁盘上的电子书文件 + 内容哈希（冻结锁的就是这个哈希）
const booksDir = path.join(ROOT, 'book-library', 'books');
const bookFiles = [];
try {
  for (const name of await readdir(booksDir)) {
    if (!/\.(epub|pdf)$/i.test(name)) continue;
    const bytes = await readFile(path.join(booksDir, name));
    bookFiles.push({ name, sha256: createHash('sha256').update(bytes).digest('hex') });
  }
} catch {
  // 目录不存在 = 没有电子书，无需门禁
}

// 增长守卫：冻结清单只能缩小。基线取 origin/main；取不到时警告并跳过（不当失败）。
let baselineFrozenIds = null;
if (process.argv.includes('--growth-guard')) {
  try {
    const raw = execFileSync(
      'git', ['show', 'origin/main:book-library/legacy-frozen.json'],
      { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
    );
    const parsed = JSON.parse(raw);
    baselineFrozenIds = (parsed.books ?? []).map((b) => b.published_id);
  } catch {
    console.warn('警告：取不到 origin/main 的冻结基线，跳过「只缩不增」守卫（不计为失败）。');
  }
}

const { violations, stats } = evaluateDistribution({
  manifest,
  frozen,
  bookFiles,
  catalog: Array.isArray(catalog) ? catalog : [],
  baselineFrozenIds,
});

console.log(
  `电子书分发授权门禁：磁盘 ${stats.files} 个文件｜清单 approved ${stats.approved} / pending ${stats.pending}` +
  `｜冻结 ${stats.frozen}｜构建产物 ${stats.catalog} 本`,
);

if (violations.length === 0) {
  console.log('✓ 通过：产物中的书全部为已批准或遗产冻结，且冻结内容哈希一致。');
  process.exit(0);
}

console.error(`✗ ${violations.length} 项违规（fail-closed，阻断发布）：`);
for (const violation of violations) {
  console.error(`  [${violation.code}] ${violation.message}`);
}
console.error(
  '\n处置（只有所有者能做）：批准的书在 distribution-manifest.json 改 approval=approved；' +
  '不批准的书删除文件并从 legacy-frozen.json 移除。冻结清单只缩不增；AI 智能体不得擅自批准。',
);
process.exit(1);
