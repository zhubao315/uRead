#!/usr/bin/env node
/**
 * generate-publication-inventory.mjs — 公开内容清单（验收整改 PROMPT 2 §一）。
 *
 * 扫描已生成的公开产物（public/notes/），逐条输出：
 *   slug / category / tags / source / public URL / content hash /
 *   audio relation / suggested bucket / approval status
 *
 * 诚实口径：
 *  - 没有任何笔记经过人工批准 → approval_status 一律 PENDING_REVIEW；
 *  - suggested_bucket 是**启发式建议**（按来源/类型信号），不是发布决定；
 *  - 本脚本只读，不改任何公开产物；白名单切换决策见 GOVERNANCE/D4。
 *
 * 输出：
 *   docs/audit/publication-inventory.json  （全量，机器可读）
 *   docs/audit/PUBLICATION_INVENTORY.md    （审计文档：分桶统计+样例行）
 *
 * 用法：node scripts/generate-publication-inventory.mjs
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE_BASE = 'https://zhubao315.github.io/uRead';
const readJson = (f) => JSON.parse(readFileSync(path.join(ROOT, f), 'utf8'));

const index = readJson('public/notes/notes.json'); // notes.json 是含 source/body 的全量主源（index.json 是搜索索引，字段不全）
const slugs = readJson('public/notes/slugs.json');
const manifest = readJson('public/notes/manifest.json');

/** 启发式分桶（建议，非决定）。顺序即优先级。 */
function suggestBucket(note) {
  const tags = note.tags ?? [];
  const source = String(note.source ?? '');
  const text = `${note.title ?? ''} ${source}`;
  if (tags.some((t) => /私人|私有|私密/.test(t))) return 'PRIVATE';
  if (/深度阅读生成/.test(source)) return 'BOOK_CONTENT'; // AI 生成的书籍关联内容：版权与质量需人工确认
  if (/经典著作/.test(source)) return 'BOOK_CONTENT'; // 经典著作正文关联：版权需确认
  if (/类型\/读书笔记/.test(tags.join(' ')) && /微信读书|^阅读$/.test(source)) return 'PUBLIC'; // 阅读 App 笔记（含公开元数据）
  if (/类型\/(参考|方法|框架|洞察|人物)/.test(tags.join(' '))) return 'APPROVED'; // 自有方法/洞察类，公开风险低
  if (!source) return 'PRIVATE'; // 无来源信号：默认按私处理，等人工确认
  return 'REVIEW';
}

const items = index.map((note) => {
  const hashId = slugs[note.slug] ?? null;
  const body = hashId
    ? (() => { try { return readJson(`public/notes/detail/${hashId}.json`).body ?? ''; } catch { return ''; } })()
    : '';
  const audioMentioned = /audio|\.mp3|音频|TTS/i.test(String(note.body ?? body).slice(0, 400));
  return {
    slug: note.slug,
    title: note.title,
    category: note.category,
    tags: note.tags ?? [],
    source: note.source ?? '',
    updated: note.updated ?? '',
    public_url: `${SITE_BASE}/read/${encodeURIComponent(note.slug)}`,
    detail_json: hashId ? `public/notes/detail/${hashId}.json` : null,
    content_hash: body ? createHash('sha256').update(body).digest('hex').slice(0, 16) : null,
    audio_relation: audioMentioned ? 'mentions-audio-in-body' : 'none',
    suggested_bucket: suggestBucket(note),
    approval_status: 'PENDING_REVIEW', // 诚实：没有人工批准记录
  };
});

const buckets = {};
for (const it of items) buckets[it.suggested_bucket] = (buckets[it.suggested_bucket] ?? 0) + 1;

const outJson = path.join(ROOT, 'docs/audit/publication-inventory.json');
const outMd = path.join(ROOT, 'docs/audit/PUBLICATION_INVENTORY.md');
mkdirSync(path.dirname(outJson), { recursive: true });

writeFileSync(outJson, JSON.stringify({
  generated_at: new Date().toISOString(),
  note_count: items.length,
  audio_count: manifest.audio_count ?? 0,
  vault_source: manifest.repo ?? 'unknown',
  policy_mode: 'allow_all_legacy（当前；切换需人工审批，见 GOVERNANCE.md D4）',
  honesty: 'suggested_bucket 为启发式建议；approval_status 全部 PENDING_REVIEW——无任何人工批准记录',
  buckets,
  items,
}, null, 2) + '\n');

const bucketOrder = ['PUBLIC', 'APPROVED', 'BOOK_CONTENT', 'PRIVATE', 'REVIEW'];
const md = [
  '---',
  'type: docs',
  'title: 公开内容清单（Publication Inventory）',
  '---',
  '',
  `生成时间：${new Date().toISOString()}`,
  '',
  `- 公开笔记总数：**${items.length}**（manifest note_count=${manifest.note_count}，audio_count=${manifest.audio_count ?? 0}）`,
  `- Vault 来源：\`${manifest.repo ?? 'unknown'}\`（私有库全量同步产物）`,
  '- 当前发布策略：\`allow_all_legacy\`（no-op）。**切换白名单必须先经人工审批**（GOVERNANCE.md · D4 决策记录）。',
  '',
  '## 诚实声明',
  '',
  '- 本清单的 `suggested_bucket` 是**启发式建议**（按来源/类型标签），不是发布决定。',
  '- 所有条目 `approval_status = PENDING_REVIEW`：历史上没有任何一篇经过逐条人工批准。',
  '- 「技术上能移除」≠「用户同意移除」。切换前需要：清单复核 → 抽样审读 → 明确批准 → dry-run 比对。',
  '',
  '## 分桶统计（建议）',
  '',
  '| 桶 | 数量 | 含义 | 处置建议 |',
  '| --- | --- | --- | --- |',
  `| PUBLIC | ${buckets.PUBLIC ?? 0} | 阅读 App 读书笔记（微信读书/阅读，含豆瓣等公开元数据） | 抽样审读后可入白名单基线 |`,
  `| APPROVED | ${buckets.APPROVED ?? 0} | 自有方法/洞察/框架类 | 人工快速复核后入基线 |`,
  `| BOOK_CONTENT | ${buckets.BOOK_CONTENT ?? 0} | AI 深度阅读生成 / 经典著作关联（版权与质量需确认） | 逐条人工审读，默认不进基线 |`,
  `| PRIVATE | ${buckets.PRIVATE ?? 0} | 无来源信号/私人标签 | 白名单切换时默认移除 |`,
  `| REVIEW | ${buckets.REVIEW ?? 0} | 信号不足，无法启发式判断 | 人工归类 |`,
  '',
  '## 分桶依据（脚本内规则，可复核）',
  '',
  '见 `scripts/generate-publication-inventory.mjs` 的 `suggestBucket()`；全量逐条数据在 `docs/audit/publication-inventory.json`（slug/URL/content hash/audio 关联/桶/审批状态）。',
  '',
  '## 每桶样例（前 3 条）',
  '',
  ...bucketOrder.flatMap((b) => {
    const sample = items.filter((i) => i.suggested_bucket === b).slice(0, 3);
    if (!sample.length) return [];
    return [
      `### ${b}（${buckets[b]}）`,
      '',
      ...sample.map((s) => `- \`${s.slug}\` · source=${s.source || '—'} · hash=${s.content_hash ?? '—'}`),
      '',
    ];
  }),
  '## 与发布执行器的关系',
  '',
  '`scripts/apply-publish-policy.mjs`（allowlist 模式）读取人工批准的清单后执行过滤；',
  '当前 `allow_all_legacy` 为显式 no-op。本清单是审批工作的输入，不是自动删除依据。',
  '',
].join('\n');

writeFileSync(outMd, md);
console.log(`[inventory] ${items.length} notes → docs/audit/publication-inventory.json + PUBLICATION_INVENTORY.md`);
console.log('[inventory] buckets:', JSON.stringify(buckets));
