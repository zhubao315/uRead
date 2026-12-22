/** 分享卡片标签核对规则：canonical 一致、图片绝对且存在、大图卡片声明、JSON-LD 合法。 */
// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { canonicalOf, localPathOf, metaContent, shareTagProblems } from '../../scripts/share-tags.mjs';

const SITE = 'https://zhubao315.github.io/uRead';
const good = (overrides = '') => `<!doctype html><html><head>
<title>《富兰克林传》 · uRead</title>
<link rel="canonical" href="${SITE}/read/n-000babbef493b8c3/" />
<meta property="og:title" content="《富兰克林传》 · uRead" />
<meta property="og:url" content="${SITE}/read/n-000babbef493b8c3/" />
<meta property="og:image" content="${SITE}/media/books/62bf776f7b57.jpg" />
<meta name="twitter:card" content="summary_large_image" />
<script type="application/ld+json">{"@context":"https://schema.org","@type":"Article"}</script>
${overrides}</head><body></body></html>`;

describe('分享卡片核对', () => {
  it('合格页面零问题；能取出 canonical 与 meta', () => {
    expect(shareTagProblems(good())).toEqual([]);
    expect(canonicalOf(good())).toBe(`${SITE}/read/n-000babbef493b8c3/`);
    expect(metaContent(good(), 'og:image')).toBe(`${SITE}/media/books/62bf776f7b57.jpg`);
  });

  it('缺 canonical、og:url 不一致都会被指出', () => {
    expect(shareTagProblems(good()).length).toBe(0);
    const noCanonical = good().replace(/<link rel="canonical"[^>]*>/, '');
    expect(shareTagProblems(noCanonical).join('\n')).toContain('缺少 canonical');
    const mismatch = good().replace(`og:url" content="${SITE}/read/n-000babbef493b8c3/"`, `og:url" content="${SITE}/read/old-slug/"`);
    expect(shareTagProblems(mismatch).join('\n')).toContain('og:url 与 canonical 不一致');
  });

  it('相对图片地址与无图却声明大图都算问题', () => {
    const relative = good().replace(`content="${SITE}/media/books/62bf776f7b57.jpg"`, 'content="media/books/x.jpg"');
    expect(shareTagProblems(relative).join('\n')).toContain('不是绝对 https');
    const noImage = good().replace(/<meta property="og:image"[^>]*>/, '');
    expect(shareTagProblems(noImage).join('\n')).toContain('没有分享图却声明大图卡片');
  });

  it('坏 JSON-LD 不放过', () => {
    const broken = good().replace('{"@context":"https://schema.org","@type":"Article"}', '{oops');
    expect(shareTagProblems(broken).join('\n')).toContain('JSON-LD 不是合法 JSON');
  });

  it('站内绝对地址映射到产物文件，站外地址不映射', () => {
    expect(localPathOf(`${SITE}/media/books/a.jpg`)).toBe('media/books/a.jpg');
    expect(localPathOf('https://example.com/a.jpg')).toBeNull();
  });
});
