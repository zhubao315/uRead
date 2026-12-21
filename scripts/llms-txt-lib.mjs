/**
 * llms.txt 生成规则（llmstxt.org 草案格式）：给 AI 阅读器一份「策展索引」而非全量转储。
 *
 * 三条硬约束在这里的落法：
 *   1. 只收录已发布公开产物（notes/lists/books 都是发布管线的输出）；
 *   2. 每条链接都指向站内真实页面——AI 引用时可回溯到源；
 *   3. 不含任何私人知识：私有 vault 未发布的内容根本不在输入里。
 *
 * 纯函数：输入数据、输出字符串，IO 由调用方（build-discovery）负责，方便单测。
 */

/** 最新笔记收录上限：策展索引要可浏览，不是把 1900 条全塞进去。 */
export const LLMS_NOTE_LIMIT = 50;
/** 书籍按笔记数取前 N：书太多，AI 引用的价值集中在有笔记沉淀的书上。 */
export const LLMS_BOOK_LIMIT = 100;

/** 链接文本里的方括号会破坏 markdown 链接，去掉即可，不改标题原意。 */
const cleanText = (value) => String(value ?? '').replace(/[[\]]/g, '').trim();
const cleanExcerpt = (value) => cleanText(String(value ?? '').replace(/\s+/g, ' ')).slice(0, 120);

export function buildLlmsTxt({
  site,
  notes = [],
  themes = [],
  lists = [],
  books = [],
}) {
  const noteUrl = (note) => `${site}read/${note.note_id || encodeURIComponent(note.slug)}/`;
  const latest = [...notes]
    .sort((a, b) => (b.updated || '').localeCompare(a.updated || ''))
    .slice(0, LLMS_NOTE_LIMIT);
  const topBooks = [...books]
    .sort((a, b) => (b.note_count ?? 0) - (a.note_count ?? 0))
    .slice(0, LLMS_BOOK_LIMIT);

  const lines = [
    '# uRead',
    '',
    '> 个人阅读档案与知识沉淀：读书笔记、主题书单与书籍档案。内容出自私人 Obsidian 仓库的已发布产物，公开内容只读，欢迎署名转载。',
    '',
    `- 全站搜索：${site}find/`,
    `- 全部读书笔记：${site}read/`,
    `- 全部书单与主题：${site}booklists/`,
    `- 书籍档案库：${site}books/`,
    `- 最新内容订阅（RSS）：${site}rss.xml`,
    `- 站点地图：${site}sitemap.xml`,
    '',
  ];

  if (latest.length) {
    lines.push('## 最新读书笔记', '');
    for (const note of latest) {
      const meta = [note.author, note.category].filter(Boolean).join(' · ');
      const excerpt = cleanExcerpt(note.excerpt);
      lines.push(`- [${cleanText(note.title)}](${noteUrl(note)})${meta ? `：${cleanText(meta)}` : ''}${excerpt ? `——${excerpt}` : ''}`);
    }
    lines.push('');
  }

  if (themes.length) {
    lines.push('## 主题阅读', '');
    for (const theme of themes) {
      const description = cleanExcerpt(theme.description);
      lines.push(`- [${cleanText(theme.title)}](${site}themes/${theme.id}/)${description ? `：${description}` : ''}（${theme.book_count ?? theme.books?.length ?? 0} 本）`);
    }
    lines.push('');
  }

  if (lists.length) {
    lines.push('## 书单', '');
    for (const list of lists) {
      const description = cleanExcerpt(list.description);
      lines.push(`- [${cleanText(list.title)}](${site}lists/${list.id}/)${description ? `：${description}` : ''}（${list.book_count ?? list.books?.length ?? 0} 本）`);
    }
    lines.push('');
  }

  if (topBooks.length) {
    lines.push(`## 书籍档案（按笔记数策展，前 ${topBooks.length} 本；全量见书籍档案库）`, '');
    for (const book of topBooks) {
      const count = book.note_count ?? 0;
      lines.push(`- [${cleanText(book.title)}](${site}books/${book.id}/)${book.author ? `：${cleanText(book.author)}` : ''}（${count} 篇笔记）`);
    }
    lines.push('');
  }

  return `${lines.join('\n').trimEnd()}\n`;
}
