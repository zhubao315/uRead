#!/usr/bin/env node
/**
 * GitHub Pages 深链回退：给每个前端路由放一份 index.html，并注入逐页 SEO 标签。
 *
 * 为什么必须要它：Pages 不像 Netlify 支持 rewrite。直接打开 /uRead/read 时
 * 它只找得到 404.html（HTTP 404），客户端路由根本没有机会执行。
 * 404.html 继续留给真正不存在的地址；已知路由必须有真实的 200 页面。
 *
 * 同时做逐页 SEO 注入：笔记/书单/主题的 fallback 页带上自己的 title、
 * description、canonical 与 OpenGraph 标签——分享某一篇的链接时，
 * 微信/Twitter/搜索引擎抓到的是这一篇的卡片，而不是全站通用文案。
 * 客户端 hydration 后 document.title 会被视图接管，静态标签只服务爬虫与分享卡片。
 */

import { closeSync, openSync, readSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const INDEX = path.join(DIST, 'index.html');
const SITE = 'https://zhubao315.github.io/uRead';

const STATIC_ROUTES = ['library', 'notes', 'booklists', 'cards', 'search', 'find', 'read', 'reader', 'workspace', 'workspace/booklists', 'themes', 'lists'];

const shell = await readFile(INDEX, 'utf8');
const notes = JSON.parse(await readFile(path.join(ROOT, 'public', 'notes', 'index.json'), 'utf8'));
const readIdMapRenamed = () => {
  try {
    const map = JSON.parse(readFileSync(path.join(ROOT, 'public', 'notes', 'id-map.json'), 'utf8'));
    return Array.isArray(map.renamed) ? map.renamed : [];
  } catch {
    return [];
  }
};
const renamed = readIdMapRenamed();
// 笔记封面（slug → 站点路径），给分享卡片当 og:image；缺失时保持全站默认图。
const noteCovers = (() => {
  try {
    const data = JSON.parse(readFileSync(path.join(ROOT, 'media', 'note-covers.json'), 'utf8'));
    return data.covers ?? {};
  } catch {
    return {};
  }
})();
// 书单/主题配图（id → 站点路径），同样用于分享卡片。
const collectionArt = (() => {
  try {
    const data = JSON.parse(readFileSync(path.join(ROOT, 'media', 'booklist-art-plan.json'), 'utf8'));
    const items = Array.isArray(data) ? data : (data.items ?? []);
    return Object.fromEntries(items.filter((i) => i.status === 'success' && i.image_path).map((i) => [i.id, i.image_path]));
  } catch {
    return {};
  }
})();
const readJson = async (name) => {
  try {
    return JSON.parse(await readFile(path.join(ROOT, 'public', 'lists', name), 'utf8'));
  } catch {
    return [];
  }
};
const [themes, booklists] = await Promise.all([readJson('themes.json'), readJson('booklists.json')]);

const esc = (value) => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** 摘要要去掉 markdown 痕迹并截断：OG description 超过 ~160 字会被裁得七零八落。 */
const plainExcerpt = (text, limit = 150) => String(text ?? '')
  .replace(/```[\s\S]*?```/g, '')
  .replace(/!?\[\[[^\]\n]*\|([^\]\n]*)\]\]/g, '$1')
  .replace(/!?\[\[([^\]\n]*)\]\]/g, '$1')
  .replace(/[#>*`\-|]/g, '')
  .replace(/\s+/g, ' ')
  .trim()
  .slice(0, limit);

/** 从 JPEG 头部读真实像素尺寸（不整读文件，只取前 128KB 足够扫到 SOF 段）。 */
const jpegSize = (() => {
  const cache = new Map();
  return (relPath) => {
    if (cache.has(relPath)) return cache.get(relPath);
    let size = null;
    try {
      const fd = openSync(path.join(ROOT, 'public', relPath), 'r');
      try {
        const buf = Buffer.alloc(128 * 1024);
        const bytes = readSync(fd, buf, 0, buf.length, 0);
        let i = 2;
        while (i + 9 < bytes) {
          if (buf[i] !== 0xff) { i += 1; continue; }
          const marker = buf[i + 1];
          if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
            size = { width: buf.readUInt16BE(i + 7), height: buf.readUInt16BE(i + 5) };
            break;
          }
          if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd9) || marker === 0x01) { i += 2; continue; }
          i += 2 + buf.readUInt16BE(i + 2);
        }
      } finally {
        closeSync(fd);
      }
    } catch {
      size = null;
    }
    cache.set(relPath, size);
    return size;
  };
})();

/** 书名解析：《1984》-乔治·奥威尔 → 1984；无《》时去掉结尾的 -作者。 */
const bookTitleOf = (note) => {
  const title = String(note.title ?? '').trim();
  const bracketed = title.match(/^《([^》]+)》/);
  if (bracketed) return bracketed[1];
  const suffix = note.author ? `-${note.author}` : '';
  return suffix && title.endsWith(suffix) ? title.slice(0, -suffix.length) : title;
};

// 路由反查表：一次建好，避免每条 fallback 都线性扫全量笔记。
const noteByRoute = new Map();
for (const note of notes) {
  noteByRoute.set(`read/${note.note_id || note.slug}`, note);
  if (note.note_id && note.slug !== note.note_id) noteByRoute.set(`read/${note.slug}`, note);
}
for (const entry of renamed) noteByRoute.set(`read/${entry.from}`, notes.find((n) => n.slug === entry.to) ?? null);
const renamedById = new Map(renamed.map((entry) => [`read/${entry.from}`, entry.id]));
const collectionByRoute = new Map([
  ...themes.map((t) => [`themes/${t.id}`, { ...t, kind: '主题', section: 'themes' }]),
  ...themes.map((t) => [`booklists/${t.id}`, { ...t, kind: '主题', section: 'themes' }]),
  ...booklists.map((l) => [`lists/${l.id}`, { ...l, kind: '书单', section: 'lists' }]),
  ...booklists.map((l) => [`booklists/${l.id}`, { ...l, kind: '书单', section: 'lists' }]),
]);

/**
 * 路由 → 该页的 SEO 文案。返回 null 表示用全站默认标签。
 * 旧地址（中文 slug / 改名前地址）的 canonical 一律指向永久地址：
 * 爬虫只该索引一个规范 URL。
 */
const seoFor = (route) => {
  const note = noteByRoute.get(route);
  if (note) {
    const canonical = `${SITE}/read/${note.note_id || encodeURIComponent(note.slug)}/`;
    const description = plainExcerpt(note.excerpt) || `《${note.title}》读书笔记：${note.author || '作者未标注'}。`;
    const cover = noteCovers[note.slug];
    const dims = cover ? jpegSize(cover) : null;
    const bookName = bookTitleOf(note);
    const jsonLd = {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: note.title,
      description,
      url: canonical,
      inLanguage: 'zh-CN',
      ...(note.updated ? { dateModified: note.updated } : {}),
      ...(cover ? { image: `${SITE}/${cover}` } : {}),
      author: { '@type': 'Person', name: '朱宝' },
      ...(bookName ? {
        about: {
          '@type': 'Book',
          name: bookName,
          ...(note.author ? { author: { '@type': 'Person', name: note.author } } : {}),
        },
      } : {}),
    };
    return {
      title: `${note.title} · uRead 读书笔记`,
      description,
      canonical,
      type: 'article',
      image: cover ? `${SITE}/${cover}` : '',
      imageWidth: dims?.width,
      imageHeight: dims?.height,
      imageAlt: `《${bookName}》读书笔记`,
      jsonLd,
    };
  }
  // 改名历史里指向已消失笔记的旧地址：只能给 canonical，不编造标题摘要。
  const legacyId = renamedById.get(route);
  if (legacyId) {
    return { canonical: `${SITE}/read/${legacyId}/`, type: 'article' };
  }
  const collection = collectionByRoute.get(route);
  if (collection) {
    const canonical = `${SITE}/${collection.section}/${collection.id}/`;
    const art = collectionArt[collection.id];
    const jsonLd = {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: collection.title,
      description: plainExcerpt(collection.description, 300) || collection.title,
      url: canonical,
      inLanguage: 'zh-CN',
      numberOfItems: collection.book_count ?? (collection.books?.length ?? 0),
      itemListElement: (collection.books ?? []).slice(0, 300).map((book, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: book.name,
      })),
    };
    return {
      title: `${collection.title} · uRead ${collection.kind}`,
      description: plainExcerpt(collection.description) || `${collection.title}：${collection.book_count ?? 0} 本。`,
      canonical,
      type: 'website',
      image: art ? `${SITE}/${art}` : '',
      // 书单配图统一由 booklist-art 管线生成，实测全部 640x360。
      imageWidth: art ? 640 : undefined,
      imageHeight: art ? 360 : undefined,
      imageAlt: `${collection.title}配图`,
      jsonLd,
    };
  }
  return null;
};

/** 把逐页标签替换进 SPA 外壳；某个标签模板不存在时跳过该标签，不产出坏 HTML。 */
const injectSeo = (html, seo) => {
  if (!seo) return html;
  let out = html;
  const replaceTag = (pattern, replacement) => {
    if (replacement && pattern.test(out)) out = out.replace(pattern, replacement);
  };
  replaceTag(/<title>[^<]*<\/title>/, seo.title ? `<title>${esc(seo.title)}</title>` : '');
  replaceTag(/<meta name="description" content="[^]*?"\s*\/?>/, seo.description ? `<meta name="description" content="${esc(seo.description)}" />` : '');
  replaceTag(/<link rel="canonical" href="[^]*?"\s*\/?>/, `<link rel="canonical" href="${esc(seo.canonical)}" />`);
  replaceTag(/<meta property="og:title" content="[^]*?"\s*\/?>/, seo.title ? `<meta property="og:title" content="${esc(seo.title)}" />` : '');
  replaceTag(/<meta property="og:description" content="[^]*?"\s*\/?>/, seo.description ? `<meta property="og:description" content="${esc(seo.description)}" />` : '');
  // og:url / og:type 原模板没有，插到 og:title 之后。
  out = out.replace(/(<meta property="og:title"[^>]*>)/, `$1\n    <meta property="og:type" content="${esc(seo.type)}" />\n    <meta property="og:url" content="${esc(seo.canonical)}" />`);
  // 有封面就换成封面；没有就不动全站默认图。
  if (seo.image) {
    replaceTag(/<meta property="og:image" content="[^]*?"\s*\/?>/, `<meta property="og:image" content="${esc(seo.image)}" />`);
    // 分享平台按真实尺寸排版卡片；尺寸拿不到就不写，不猜。
    const imgMeta = [
      seo.imageWidth ? `\n    <meta property="og:image:width" content="${seo.imageWidth}" />` : '',
      seo.imageHeight ? `\n    <meta property="og:image:height" content="${seo.imageHeight}" />` : '',
      `\n    <meta property="og:image:alt" content="${esc(seo.imageAlt ?? '')}" />`,
    ].join('');
    out = out.replace(/(<meta property="og:image"[^>]*>)/, `$1${imgMeta}`);
    // 有图就用大图卡片。
    replaceTag(/<meta name="twitter:card" content="summary"\s*\/?>/, '<meta name="twitter:card" content="summary_large_image" />');
  }
  // 结构化数据：爬虫与分享平台都读得懂「这是一篇关于某本书的笔记 / 一份书单」。
  if (seo.jsonLd) {
    out = out.replace('</head>', `    <script type="application/ld+json">${JSON.stringify(seo.jsonLd)}</script>\n  </head>`);
  }
  return out;
};

const targets = [
  ...STATIC_ROUTES.map((route) => ({ route, seo: null })),
  ...notes.map((note) => ({ route: `read/${note.note_id || note.slug}`, seo: seoFor(`read/${note.note_id}`) })),
  // 旧中文 slug 地址已有外部分享，fallback 页继续保留（目录名用解码后的原始字符，
  // 服务器会先 percent-decode 请求路径再找文件），客户端加载后 Replace 到永久 ID。
  ...notes.filter((note) => note.note_id && note.slug !== note.note_id).map((note) => ({ route: `read/${note.slug}`, seo: seoFor(`read/${note.slug}`) })),
  // 改名历史里的旧地址同样保留 fallback，客户端按 id-map.renamed 解析。
  ...renamed.map((entry) => ({ route: `read/${entry.from}`, seo: seoFor(`read/${entry.from}`) })),
  ...collectionByRoute.keys().map((route) => ({ route, seo: seoFor(route) })),
];
for (const { route, seo } of targets) {
  const dir = path.join(DIST, route);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'index.html'), injectSeo(shell, seo), 'utf8');
}
console.log(`深链回退已生成：${targets.length} 条路由（${STATIC_ROUTES.length} 个页面 + ${notes.length} 篇笔记 + ${collectionByRoute.size / 2} 份栏目）`);
