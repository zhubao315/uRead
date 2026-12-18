import { describe, expect, it } from 'vitest';

import { archiveToCsv, archiveToJson, noteToMarkdown, type ArchiveCsvRow } from '../../src/data/exportArchive';
import type { PublicNote } from '../../src/data/publicNotes';

const note = {
  slug: 'B1-文学虚构__《1984》-乔治·奥威尔',
  note_id: 'n-ed771246da859587',
  title: '《1984》-乔治·奥威尔',
  author: '乔治·奥威尔',
  category: 'B1-文学虚构',
  created: '2022-08-09',
  updated: '2026-11-23',
  source: '微信读书',
  status: '已读',
  tags: ['类型/读书笔记', '维度/文学'],
  aliases: [],
  body: '# 正文\n\n双引号 " 与逗号，都要被 CSV 照顾到。',
  source_ref: { path: 'B1/x.md', sha: 'abc', url: '' },
  content_hash: 'h',
  audio: false,
} as PublicNote;

describe('noteToMarkdown', () => {
  it('产出可回灌 Obsidian 的 frontmatter + 正文 + 永久地址', () => {
    const md = noteToMarkdown(note);
    expect(md).toContain('title: "《1984》-乔治·奥威尔"');
    expect(md).toContain('note_id: n-ed771246da859587');
    expect(md).toContain('# 正文');
    expect(md).toContain('https://zhubao315.github.io/uRead/read/n-ed771246da859587');
    expect(md.startsWith('---\n')).toBe(true);
  });

  it('没有 note_id 时地址退回 slug 编码', () => {
    const md = noteToMarkdown({ ...note, note_id: '' });
    expect(md).toContain(`/read/${encodeURIComponent(note.slug)}`);
  });
});

describe('archiveToCsv', () => {
  const rows: ArchiveCsvRow[] = [{
    title: '《1984》-乔治·奥威尔',
    author: '奥威尔',
    category: 'B1',
    updated: '2026-11-23',
    tags: ['类型/读书笔记', '维度/文学'],
    noteId: 'n-ed771246da859587',
    url: 'https://example.invalid/read/n-x',
  }];

  it('带 BOM 头，Excel 打开不乱码', () => {
    expect(archiveToCsv(rows).startsWith('\uFEFF书名,作者,')).toBe(true);
  });

  it('逗号、引号、换行按 CSV 规则转义', () => {
    const csv = archiveToCsv([{ ...rows[0], title: '名字,「引号」' }]);
    expect(csv).toContain('"名字,「引号」"');
  });

  it('每行一条记录', () => {
    expect(archiveToCsv([...rows, ...rows]).trim().split('\n')).toHaveLength(3);
  });
});

describe('archiveToJson', () => {
  it('带导出时间与计数，正文原样保留', () => {
    const json = JSON.parse(archiveToJson([note]));
    expect(json.note_count).toBe(1);
    expect(json.exported_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(json.notes[0].body).toBe(note.body);
  });
});
