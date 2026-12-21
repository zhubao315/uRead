/** 书籍关联：权威 wikilink 才聚合，同书名不同作者不自动合并，原始说明保留。 */
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { buildBookCatalog, renderBookDetail, renderBookIndex } from '../../scripts/books-index.mjs';

const note = (slug: string, title: string, author = '') => ({
  slug, title, author, category: 'B1-文学虚构', body: '## 摘录\n\n一段原文。',
  audio: false, source_ref: { path: `books/${slug}.md`, sha: '' },
});
const list = {
  id: 'l1', kind: 'booklist', title: '年度书单',
  books: [{
    name: '《三体》', author: '刘慈欣', note: '《三体》', note_slug: 'note-1',
    note_title: '三体', detail: '中国科幻的里程碑，值得反复读黑暗森林。',
  }],
};

describe('书籍索引聚合', () => {
  it('书单的已解析 wikilink 才是权威关联，推荐说明不丢', () => {
    const { books } = buildBookCatalog([note('note-1', '三体（全集）', '刘慈欣')], [list]);
    expect(books).toHaveLength(1);
    expect(books[0].notes.map((n) => n.slug)).toEqual(['note-1']);
    expect(books[0].lists[0].recommendation).toContain('黑暗森林');
    expect(books[0].aliases).toContain('《三体》');
  });

  it('书籍详情页的笔记链接优先永久 URL：合法 note_id 走 /read/n-<hex>，否则退回 slug', () => {
    const withId = { ...note('B1__三体', '三体（全集）', '刘慈欣'), note_id: 'n-0123456789abcdef' };
    const badId = { ...note('B1__流浪地球', '流浪地球'), note_id: 'not-a-valid-id' };
    const noId = { ...note('B1__活着', '活着'), note_id: '' };
    const { books } = buildBookCatalog([withId, badId, noId], []);
    const detailOf = (title: string) => renderBookDetail(books.find((b) => b.original_title === title)!);
    expect(detailOf('三体（全集）')).toContain('../read/n-0123456789abcdef/');
    expect(detailOf('流浪地球')).toContain(`../read/${encodeURIComponent('B1__流浪地球')}/`);
    expect(detailOf('活着')).toContain(`../read/${encodeURIComponent('B1__活着')}/`);
  });

  it('a11y：静态页正文链接默认下划线，品牌链接不覆盖可及名称', () => {
    const { books } = buildBookCatalog([note('note-1', '三体（全集）', '刘慈欣')], []);
    const index = renderBookIndex(books, []);
    // link-in-text-block：正文内链接不能只靠颜色区分，必须带下划线。
    expect(index).toContain('a{color:var(--brand);text-decoration:underline}');
    // label-content-name-mismatch：品牌链接的可及名称由可见文字计算，不再用不匹配的 aria-label 覆盖。
    expect(index).toContain('class="uread-brand" href="/uRead/"');
    expect(index).not.toContain('aria-label="uRead 首页"');
  });

  it('自著书稿 CTA 共用单一数据源：目录可查时给阅读器链接，查不到时降级占位', () => {
    const slug = 'B5-科技科普__《知识库工程学》-朱宝';
    const { books } = buildBookCatalog([note(slug, '《知识库工程学》-朱宝', '朱宝')], []);
    const detail = (options: object) => renderBookDetail(books[0], undefined, options);
    const linked = detail({ readerIds: ['38036cf7bf29'] });
    expect(linked).toContain('https://zhubao315.github.io/books/knowledge-base-engineering/');
    expect(linked).toContain('../reader.html?id=38036cf7bf29');
    expect(linked).not.toContain('在线阅读整理中');
    // 目录里没有这本书：只显示占位文字，不留死链。
    const placeholder = detail({ readerIds: [] });
    expect(placeholder).not.toContain('reader.html?id=');
    expect(placeholder).toContain('在线阅读整理中');
    // 调用方没给目录：不臆断不可用，照常给出链接。
    expect(detail({})).toContain('../reader.html?id=38036cf7bf29');
  });

  it('同名不同作者不合并，保留两条原始书名', () => {
    const { books } = buildBookCatalog([
      note('a', '《人生》', '路遥'), note('b', '《人生》', '季羡林'),
    ], []);
    expect(books).toHaveLength(2);
    expect(books.map((b) => b.original_title)).toEqual(['《人生》', '《人生》']);
    expect(books.map((b) => b.author)).toEqual(['路遥', '季羡林']);
  });

  it('未关联的笔记各自成书，不因为标题相似而丢掉', () => {
    const { books, summary } = buildBookCatalog([
      note('a', '甲笔记'), note('b', '乙笔记'),
    ], []);
    expect(summary.unlinked_notes).toBe(2);
    expect(books).toHaveLength(2);
  });


  it('只在书名作者唯一吻合时写入真实 library_book_id，并用它生成阅读链接', () => {
    const { books } = buildBookCatalog(
      [note('n1', '《吾辈如神》-彼得·戴曼迪斯', '彼得·戴曼迪斯')],
      [],
      [{ id: 'lib-abc', title: '《吾辈如神》', author: '彼得·戴曼迪斯', format: 'pdf', cover: '' }],
    );
    expect(books[0].library_book_id).toBe('lib-abc');
    expect(renderBookDetail(books[0])).toContain('reader.html?id=lib-abc');
  });

  it('没有匹配电子书时不生成假阅读链接，首页仍展示真实电子书区', () => {
    const { books } = buildBookCatalog([note('n1', '无匹配的笔记', '')], [], []);
    expect(books[0].library_book_id).toBe('');
    expect(renderBookDetail(books[0])).not.toContain('reader.html?id=');
    const html = renderBookIndex(books, [
      { id: 'lib-xyz', title: '《真实书》', author: '作者', format: 'epub', cover: '' },
    ]);
    expect(html).toContain('reader.html?id=lib-xyz');
    expect(html).toContain('可在线阅读的电子书');
  });

  it('有已审核的笔记封面时静态书页优先使用它，真实 EPUB 封面仍最高优先级', () => {
    const book = buildBookCatalog([note('n1', '《1984》-乔治·奥威尔', '乔治·奥威尔')], []).books[0];
    const coverMap = {
      [book.id]: {
        src: `media/books/${book.id}.jpg`,
        stem: '《1984》-乔治·奥威尔.jpg',
        douban: 'https://book.douban.com/subject/4820710/',
      },
    };
    expect(renderBookDetail(book, coverMap)).toContain(`../../media/books/${book.id}.jpg`);
    expect(renderBookIndex([{ ...book, cover: 'cover.png' }], [], coverMap)).toContain('./cover.png');
  });

  it('无真实封面时展示 uRead 主题视觉（不冒充出版封面），空关联给出真实空状态', () => {
    const book = {
      ...buildBookCatalog([note('a', '无封面书')], []).books[0],
      notes: [], cover: '',
    };
    const html = renderBookDetail(book);
    expect(html).toContain('这本书还没有关联笔记');
    // 生成封面是 uRead 主题视觉，路径明确，不能伪装成真实出版封面。
    expect(html).toContain('<img class="cover"');
    expect(html).toContain('../../media/books/');
    expect(html).not.toContain('真实出版封面');
  });
});
