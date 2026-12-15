/**
 * 发布策略执行器（生态进化 R5：Agent First 安全边界）。
 *
 * 职责单一：按 `publishing/policy.json` 把**未授权**笔记及其音频从公开
 * 产物（public/notes/ 与 public/audio/）中移除，补上 PUBLISH_POLICY_NOTE
 * §2 第 4 步的人工缺口。敏感信息扫描不在此处——那是 publish-check 与
 * deploy.yml 门禁的职责；本脚本只做授权过滤（isNoteAllowed）。
 *
 * 模式行为：
 * - `allow_all_legacy`：**no-op**，直接退出 0（线上现状零变化；切换是
 *   人工发布决策，本脚本不擅自改变任何可见内容）。
 * - `allowlist`：默认拒绝。未授权笔记从 index.json / slugs.json /
 *   notes.json / manifest.json / detail/<hash>.json 移除，其音频一并删除
 *   （音频跟随正文权限，publish-policy.audioOrphans 的语义）。
 *
 * 只读 policy、只写产物目录；不碰私库、不碰缓存、不联网。
 *
 * Usage:
 *   node scripts/apply-publish-policy.mjs [--dry-run]
 *   node scripts/apply-publish-policy.mjs --policy=path --notes-dir=path --audio-dir=path
 */

import { createHash } from 'node:crypto';
import { readFile, readdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { isNoteAllowed } from './publish-policy.mjs';
import { audioName } from './notes-format.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

const sha16 = (s) => createHash('sha256').update(s).digest('hex').slice(0, 16);

/**
 * 对公开产物执行授权过滤。返回统计（不抛业务错；产物缺失即报错）。
 * @param {object} opts
 * @param {string} opts.notesDir  public/notes 目录
 * @param {string} opts.audioDir  public/audio 目录（可为空目录或不存在）
 * @param {object} opts.policy    publishing/policy.json 内容
 * @param {boolean} opts.dryRun   只报告不写文件
 */
export async function enforcePolicy({ notesDir, audioDir, policy, dryRun = false }) {
  const mode = policy?.mode;
  if (mode === 'allow_all_legacy') {
    return { mode, applied: false, reason: 'legacy 模式不改变线上现状（切换是人工发布决策）', removed: [], kept: 0 };
  }
  if (mode !== 'allowlist') {
    throw new Error(`未知发布模式：${mode}`);
  }

  const readJson = async (name) => JSON.parse(await readFile(path.join(notesDir, name), 'utf8'));
  const index = await readJson('index.json');
  const slugs = await readJson('slugs.json');
  const payload = await readJson('notes.json'); // 全量数组（含正文）
  const manifest = await readJson('manifest.json');

  const noteBySlug = new Map(payload.map((n) => [n.slug, n]));
  const kept = [];
  const removed = [];
  for (const entry of index) {
    // isNoteAllowed 需要 slug/category/tags；index 条目恰好携带这三者。
    if (isNoteAllowed({ slug: entry.slug, category: entry.category, tags: entry.tags }, policy)) {
      kept.push(entry);
    } else {
      removed.push({ slug: entry.slug, content_hash: entry.content_hash, audio: !!entry.audio });
    }
  }

  const result = { mode, applied: !dryRun, dryRun, removed, kept: kept.length, total: index.length };
  if (!removed.length) {
    result.noop = true;
    return result;
  }
  if (dryRun) return result;

  // 1) index.json / slugs.json
  await writeFile(path.join(notesDir, 'index.json'), JSON.stringify(kept, null, 2), 'utf8');
  const keptSlugs = Object.fromEntries(Object.entries(slugs).filter(([s]) => kept.find((k) => k.slug === s)));
  await writeFile(path.join(notesDir, 'slugs.json'), JSON.stringify(keptSlugs, null, 2), 'utf8');

  // 2) notes.json（全量 payload 同步过滤）+ manifest 重算
  const keptPayload = payload.filter((n) => keptSlugs[n.slug] !== undefined);
  const payloadStr = JSON.stringify(keptPayload);
  const version = sha16(payloadStr);
  await writeFile(path.join(notesDir, 'notes.json'), payloadStr, 'utf8');
  await writeFile(
    path.join(notesDir, 'manifest.json'),
    JSON.stringify(
      { ...manifest, version, note_count: keptPayload.length, audio_count: keptPayload.filter((n) => n.audio).length },
      null,
      2
    ),
    'utf8'
  );

  // 3) detail/<hash>.json：删除被移除笔记的详情文件
  const detailDir = path.join(notesDir, 'detail');
  for (const r of removed) {
    await unlink(path.join(detailDir, `${r.content_hash}.json`)).catch(() => {});
  }

  // 4) 音频跟随正文权限
  for (const r of removed) {
    if (!r.audio) continue;
    await unlink(path.join(audioDir, audioName(r.content_hash))).catch(() => {});
  }

  return result;
}

/** 列出 allowlist 模式下当前会被移除的条目（预览；只读）。 */
export async function previewPolicy({ notesDir, policy }) {
  const index = JSON.parse(await readFile(path.join(notesDir, 'index.json'), 'utf8'));
  const blocked = index.filter(
    (entry) => !isNoteAllowed({ slug: entry.slug, category: entry.category, tags: entry.tags }, policy)
  );
  return { mode: policy.mode, total: index.length, wouldRemove: blocked.map((b) => b.slug) };
}

const main = async () => {
  const argv = process.argv.slice(2);
  const argOf = (name, dflt) => {
    const hit = argv.find((a) => a.startsWith(`--${name}=`));
    return hit ? hit.slice(name.length + 3) : dflt;
  };
  const dryRun = argv.includes('--dry-run');
  const policyPath = argOf('policy', path.join(ROOT, 'publishing', 'policy.json'));
  const notesDir = argOf('notes-dir', path.join(ROOT, 'public', 'notes'));
  const audioDir = argOf('audio-dir', path.join(ROOT, 'public', 'audio'));

  const policy = JSON.parse(await readFile(policyPath, 'utf8'));
  const result = await enforcePolicy({ notesDir, audioDir, policy, dryRun });

  if (result.applied === false && result.reason) {
    console.log(`[apply-publish-policy] ${result.reason}`);
    return 0;
  }
  if (result.noop) {
    console.log(`[apply-publish-policy] allowlist 模式下无未授权条目（${result.kept}/${result.total} 保留）`);
    return 0;
  }
  const verb = dryRun ? '将移除' : '已移除';
  console.log(`[apply-publish-policy] ${verb} ${result.removed.length} 篇未授权笔记（保留 ${result.kept}/${result.total}）`);
  for (const r of result.removed) console.log(`  - ${r.slug}${r.audio ? '（含音频）' : ''}`);
  return 0;
};

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) main().catch((err) => { console.error(String(err?.message ?? err)); process.exit(1); });
