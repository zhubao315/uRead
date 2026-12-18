/**
 * 阅读时长估算：中文按字、西文按词折算，给读者一个「这篇要读多久」的预期。
 *
 * 口径（宁可略长，不要让人低估）：
 *   - CJK 字符每字计 1 个「词位」；
 *   - 拉丁词每 2 词计 1 个「词位」（英文阅读速度约为中文的 2 倍/分钟）；
 *   - Markdown 语法符号不计入；
 *   - 每分钟 400 词位，向上取整，最少 1 分钟。
 */

const CJK = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g;
const LATIN_WORD = /[A-Za-zÀ-ɿ0-9]+/g;

export function estReadingMinutes(body: string): number {
  const text = String(body ?? '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ');
  const cjk = (text.match(CJK) ?? []).length;
  const words = (text.match(LATIN_WORD) ?? []).length;
  const units = cjk + words / 2;
  return Math.max(1, Math.ceil(units / 400));
}
