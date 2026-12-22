#!/usr/bin/env node
/**
 * 分享卡片与发现层标签核对（构建产物上运行）。
 *
 * 逐篇分享卡片是 SEO 的实际门面：canonical 必须指向永久地址，og:url 必须与它
 * 一致，og:image 必须是绝对 https 且文件真的在产物里，有图才声明大图卡片，
 * JSON-LD 必须可解析。栏目页还要声明自己的 RSS/JSON Feed。
 *
 * 用法：node scripts/share-tags.mjs  （需要先 npm run build）
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://zhubao315.github.io/uRead';

export function metaContent(html, key) {
  const pattern = new RegExp(`<meta (?:property|name)=["']${key}["'] content=["']([^"']*)["']`, 'i');
  return pattern.exec(html)?.[1] ?? '';
}

export function canonicalOf(html) {
  return /<link rel="canonical" href="([^"]*)"/.exec(html)?.[1] ?? '';
}

/**
 * 单页的分享标签问题清单（空数组 = 合格）。
 * @param {string} html
 * @returns {string[]}
 */
export function shareTagProblems(html) {
  const problems = [];
  const canonical = canonicalOf(html);
  if (!canonical) problems.push('缺少 canonical');
  const ogUrl = metaContent(html, 'og:url');
  if (ogUrl && canonical && ogUrl !== canonical) problems.push(`og:url 与 canonical 不一致：${ogUrl} ≠ ${canonical}`);
  if (!metaContent(html, 'og:title')) problems.push('缺少 og:title');
  const image = metaContent(html, 'og:image');
  if (image && !/^https:\/\//.test(image)) problems.push(`og:image 不是绝对 https：${image}`);
  const card = metaContent(html, 'twitter:card');
  // 没有专属封面时全站默认图 + summary 卡片是合理的；反过来「声明大图却没图」才是坏卡片。
  if (!image && card === 'summary_large_image') problems.push('没有分享图却声明大图卡片');
  for (const match of html.matchAll(/<script type="application\/ld\+json">([^<]*)<\/script>/g)) {
    try { JSON.parse(match[1]); } catch { problems.push('JSON-LD 不是合法 JSON'); }
  }
  return problems;
}

/** 绝对站内地址 → 产物里的本地文件；站外地址返回 null。 */
export function localPathOf(url) {
  if (!url.startsWith(`${SITE}/`)) return null;
  return decodeURIComponent(url.slice(SITE.length + 1));
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const DIST = path.join(ROOT, 'dist');
  if (!existsSync(DIST)) {
    console.error('没有 dist/：先运行 npm run build。');
    process.exit(1);
  }
  const pages = [];
  const collect = (base, kind, filter = () => true) => {
    const dir = path.join(DIST, base);
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir)) {
      const file = path.join(dir, entry, 'index.html');
      if (filter(entry) && existsSync(file)) pages.push({ file, kind });
    }
  };
  // public/read/book-* 是旧的手写跳转存根（无 canonical），不属于本检查。
  collect('read', 'note', (name) => !name.startsWith('book-'));
  collect('themes', 'collection');
  collect('lists', 'collection');

  const problems = [];
  for (const { file, kind } of pages) {
    const rel = path.relative(DIST, file);
    const html = readFileSync(file, 'utf8');
    for (const problem of shareTagProblems(html)) problems.push(`${rel}: ${problem}`);
    const canonical = canonicalOf(html);
    if (kind === 'note' && !/\/read\/n-[0-9a-f]{16}\/$/.test(canonical)) {
      problems.push(`${rel}: canonical 不是永久地址：${canonical}`);
    }
    if (kind === 'collection' && !html.includes('application/rss+xml')) {
      problems.push(`${rel}: 栏目页缺少 RSS/JSON Feed 声明`);
    }
    const local = localPathOf(metaContent(html, 'og:image'));
    if (local && !existsSync(path.join(DIST, local))) problems.push(`${rel}: og:image 文件不存在：${local}`);
  }

  if (problems.length) {
    console.error(`分享卡片核对未通过（${problems.length} 项）：\n${problems.slice(0, 40).join('\n')}`);
    process.exit(1);
  }
  console.log(`分享卡片核对通过：${pages.length} 个页面（笔记永久地址、og 一致、图片存在、栏目 feed 声明）。`);
}
