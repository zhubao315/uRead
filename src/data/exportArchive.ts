/**
 * 阅读档案导出：把「你的数据属于你」做成按钮，而不是口号。
 *
 * 三档导出，代价递增、用途不同：
 *   - 单篇 Markdown：详情页一键，frontmatter + 正文 + 永久地址，可直接回灌 Obsidian；
 *   - 档案 CSV：列表页一键，用已加载的索引数据（不额外下载），给表格软件做统计；
 *   - 全量 JSON：列表页两步确认，下载全部正文（~26MB），完整备份。
 *
 * 全部在浏览器本地生成 Blob 下载，不经任何服务器——本地优先的最后一米。
 */

import type { PublicNote } from './publicNotes';

/** 触发浏览器下载。文件名带日期，多次导出不互相覆盖。 */
export function downloadBlob(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  //  revoke 要在点击之后：同步 revoke 部分浏览器会取消下载。
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function exportDate(): string {
  return new Date().toISOString().slice(0, 10);
}

/** 单篇笔记 → 可直接回灌 Obsidian 的 Markdown（frontmatter + 正文 + 出处）。 */
export function noteToMarkdown(note: PublicNote): string {
  const lines = [
    '---',
    `title: "${note.title.replace(/"/g, '\\"')}"`,
    note.author ? `author: "${note.author.replace(/"/g, '\\"')}"` : '',
    note.category ? `category: "${note.category}"` : '',
    note.updated ? `updated: ${note.updated}` : '',
    note.tags?.length ? `tags:\n${note.tags.map((tag) => `  - ${tag}`).join('\n')}` : '',
    note.note_id ? `note_id: ${note.note_id}` : '',
    'exported_from: uRead',
    '---',
    '',
    note.body,
    '',
    `> 永久地址：https://zhubao315.github.io/uRead/read/${note.note_id || encodeURIComponent(note.slug)}`,
    '',
  ];
  return lines.filter((line, index) => line !== '' || lines[index - 1] !== '').join('\n');
}

const csvCell = (value: string): string =>
  /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;

export interface ArchiveCsvRow {
  title: string;
  author: string;
  category: string;
  updated: string;
  tags: string[];
  noteId: string;
  url: string;
}

/** 档案 CSV：BOM 头保证 Excel 直接打开不乱码。 */
export function archiveToCsv(rows: ArchiveCsvRow[]): string {
  const header = '书名,作者,分类,更新日期,标签,note_id,永久地址';
  const body = rows.map((row) => [
    row.title,
    row.author,
    row.category,
    row.updated,
    row.tags.join(' / '),
    row.noteId,
    row.url,
  ].map(csvCell).join(','));
  return `\uFEFF${[header, ...body].join('\n')}\n`;
}

/** 全量 JSON：版本 + 导出时间 + 全部笔记，字段原样保留。 */
export function archiveToJson(notes: PublicNote[]): string {
  return JSON.stringify({
    exported_at: new Date().toISOString(),
    source: 'uRead 公开阅读档案',
    note_count: notes.length,
    notes,
  }, null, 1);
}
