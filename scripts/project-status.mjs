#!/usr/bin/env node
/**
 * PROJECT-STATUS 的数字块由产物生成，不手写。
 *
 * 为什么：该文件自称「唯一基线」，但手写数字长期漂移（页头 0.34.5 /
 * 254 个用例 / 1739 篇笔记 / 2 本书库，而实际早已是另一套值）。
 * 现在数字块由本脚本从 public/、book-library/、package.json 计算，
 * reconcile-release（自动同步流水线会跑）负责刷新，CI 单测负责核对。
 *
 * 用法：node scripts/project-status.mjs [--write]
 *   默认 --check：不一致时退出码 1 并打印差异提示。
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildFallbackRoutes } from './deep-link-routes.mjs';

export const STATUS_FACTS_START = '<!-- STATUS:FACTS -->';
export const STATUS_FACTS_END = '<!-- /STATUS:FACTS -->';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DOC = path.join(ROOT, 'docs', 'PROJECT-STATUS.md');

/**
 * @param {{version: string, noteCount: number, audioCount: number, themeCount: number,
 *   booklistCount: number, libraryCount: number, approvedCount: number, frozenCount: number,
 *   fallbackRouteCount: number}} facts
 * @returns {string} 带标记的 Markdown 数字块
 */
export function renderStatusFacts(facts) {
  const rows = [
    ['版本', facts.version, '`node -p "require(\'./package.json\').version"`'],
    ['公开笔记', `${facts.noteCount} 篇 / ${facts.audioCount} 篇匹配音频`, '`cat public/notes/manifest.json`'],
    ['公开栏目', `${facts.themeCount} 主题 / ${facts.booklistCount} 书单`, '`cat public/lists/manifest.json`'],
    ['书库', `${facts.libraryCount} 本（approved ${facts.approvedCount} / 遗产冻结 ${facts.frozenCount}）`, '`cat book-library/distribution-manifest.json`'],
    ['深链回退', `${facts.fallbackRouteCount} 条路由`, '`npm run build:fallbacks`（与本块同一条公式）'],
  ];
  return [
    STATUS_FACTS_START,
    '| 口径 | 真实值 | 复核命令 |',
    '| --- | --- | --- |',
    ...rows.map(([label, value, command]) => `| ${label} | ${value} | ${command} |`),
    STATUS_FACTS_END,
  ].join('\n');
}

/** 只替换标记块，其余内容（数据边界、能力清单、已知限制）原样保留。 */
export function replaceStatusFacts(markdown, block) {
  const start = markdown.indexOf(STATUS_FACTS_START);
  const end = markdown.indexOf(STATUS_FACTS_END);
  if (start < 0 || end < start) throw new Error('PROJECT-STATUS 缺少 STATUS:FACTS 标记');
  return `${markdown.slice(0, start)}${block}${markdown.slice(end + STATUS_FACTS_END.length)}`;
}

/** @returns {boolean} 文档里的数字块是否与给定事实一致 */
export function isStatusCurrent(markdown, facts) {
  return markdown.includes(renderStatusFacts(facts));
}

/** 从仓库产物收集事实（IO 只在这里）。 */
export function collectStatusFacts(root = ROOT) {
  const readJson = (file) => JSON.parse(readFileSync(path.join(root, file), 'utf8'));
  const notesManifest = readJson('public/notes/manifest.json');
  const listsManifest = readJson('public/lists/manifest.json');
  const notes = readJson('public/notes/index.json');
  const idMap = readJson('public/notes/id-map.json');
  const themes = readJson('public/lists/themes.json');
  const booklists = readJson('public/lists/booklists.json');
  const distribution = readJson('book-library/distribution-manifest.json');
  const frozen = readJson('book-library/legacy-frozen.json');

  const approved = distribution.books.filter((book) => book.approval === 'approved');
  const frozenBooks = frozen.books ?? [];
  // 同一本书可能既 approved 又在冻结清单：按 published_id 去重才是真实收录数。
  const libraryIds = new Set([
    ...approved.map((book) => book.published_id),
    ...frozenBooks.map((book) => book.published_id),
  ]);

  return {
    version: readJson('package.json').version,
    noteCount: notesManifest.note_count,
    audioCount: notesManifest.audio_count ?? 0,
    themeCount: listsManifest.theme_count,
    booklistCount: listsManifest.booklist_count,
    libraryCount: libraryIds.size,
    approvedCount: approved.length,
    frozenCount: frozenBooks.length,
    fallbackRouteCount: buildFallbackRoutes({ notes, renamed: idMap.renamed ?? [], themes, booklists }).length,
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const write = process.argv.includes('--write');
  const markdown = readFileSync(DOC, 'utf8');
  const facts = collectStatusFacts();
  const block = renderStatusFacts(facts);
  if (write) {
    writeFileSync(DOC, replaceStatusFacts(markdown, block), 'utf8');
    console.log(`PROJECT-STATUS 数字块已更新：${JSON.stringify(facts)}`);
  } else if (markdown.includes(block)) {
    console.log('PROJECT-STATUS 数字块与产物一致。');
  } else {
    console.error('PROJECT-STATUS 数字块与产物不一致，运行 npm run status:write 更新。');
    console.error(`期望：\n${block}`);
    process.exit(1);
  }
}
