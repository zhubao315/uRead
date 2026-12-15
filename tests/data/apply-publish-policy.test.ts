/**
 * 发布策略执行器（R5）：legacy 模式零变化；allowlist 模式把未授权笔记
 * 从公开产物中移除（含详情与音频），计数与清单一致。
 */
// @vitest-environment node
import { mkdtemp, mkdir, readFile, writeFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { enforcePolicy, previewPolicy } from '../../scripts/apply-publish-policy.mjs';
import { audioName } from '../../scripts/notes-format.mjs';

const NOTE_A = { slug: 'a', title: 'A', author: '', category: 'B1-文学虚构', updated: '2026-11-01', tags: [], aliases: [], excerpt: '', audio: true, content_hash: 'aaa111', source_ref: { path: 'x/a.md' }, body: '正文A' };
const NOTE_B = { slug: 'b', title: 'B', author: '', category: 'B2-历史', updated: '2026-11-02', tags: [], aliases: [], excerpt: '', audio: false, content_hash: 'bbb222', source_ref: { path: 'x/b.md' }, body: '正文B' };
const NOTE_C = { slug: 'c', title: 'C', author: '', category: 'B1-文学虚构', updated: '2026-11-03', tags: ['私密'], aliases: [], excerpt: '', audio: false, content_hash: 'ccc333', source_ref: { path: 'x/c.md' }, body: '正文C' };

const legacyPolicy = { version: 1, mode: 'allow_all_legacy', allow: [], deny: [], category_allow: [], tag_deny: [], sensitive_patterns: [], require_approval: true };
const allowlistPolicy = { ...legacyPolicy, mode: 'allowlist', allow: ['a'], tag_deny: ['私密'] };

/** 构造一套最小公开产物（index/slugs/notes/manifest/detail/audio）。 */
async function makeArtifacts() {
  const root = await mkdtemp(path.join(tmpdir(), 'upp-'));
  const notesDir = path.join(root, 'notes');
  const audioDir = path.join(root, 'audio');
  await mkdir(path.join(notesDir, 'detail'), { recursive: true });
  await mkdir(audioDir, { recursive: true });
  const notes = [NOTE_A, NOTE_B, NOTE_C];
  const index = notes.map(({ slug, title, author, category, updated, tags, aliases, excerpt, audio, content_hash, source_ref }) => ({
    slug, title, author, category, updated, tags, aliases, excerpt, audio, content_hash, source_path: source_ref.path,
  }));
  await writeFile(path.join(notesDir, 'index.json'), JSON.stringify(index), 'utf8');
  await writeFile(path.join(notesDir, 'slugs.json'), JSON.stringify(Object.fromEntries(notes.map((n) => [n.slug, n.content_hash]))), 'utf8');
  await writeFile(path.join(notesDir, 'notes.json'), JSON.stringify(notes), 'utf8');
  await writeFile(path.join(notesDir, 'manifest.json'), JSON.stringify({ version: 'old', note_count: 3, audio_count: 1 }), 'utf8');
  for (const n of notes) {
    await writeFile(path.join(notesDir, 'detail', `${n.content_hash}.json`), JSON.stringify(n), 'utf8');
  }
  await writeFile(path.join(audioDir, audioName('aaa111')), 'RIFFfake', 'utf8');
  return { root, notesDir, audioDir };
}

const readJson = async (p: string) => JSON.parse(await readFile(p, 'utf8'));

describe('apply-publish-policy 执行器', () => {
  it('legacy 模式：严格 no-op，产物逐字节不变', async () => {
    const { notesDir, audioDir } = await makeArtifacts();
    const before = await readFile(path.join(notesDir, 'notes.json'), 'utf8');
    const result = await enforcePolicy({ notesDir, audioDir, policy: legacyPolicy });
    expect(result.applied).toBe(false);
    expect(result.reason).toContain('人工发布决策');
    expect(await readFile(path.join(notesDir, 'notes.json'), 'utf8')).toBe(before);
  });

  it('allowlist 模式：未授权笔记从全部产物中消失，音频跟随正文', async () => {
    const { notesDir, audioDir } = await makeArtifacts();
    const result = await enforcePolicy({ notesDir, audioDir, policy: allowlistPolicy });
    expect(result.applied).toBe(true);
    // a 保留；b（未授权）、c（tag_deny）移除
    expect(result.removed.map((r) => r.slug).sort()).toEqual(['b', 'c']);
    expect(result.kept).toBe(1);

    const index = await readJson(path.join(notesDir, 'index.json'));
    expect(index.map((n: { slug: string }) => n.slug)).toEqual(['a']);
    const slugs = await readJson(path.join(notesDir, 'slugs.json'));
    expect(Object.keys(slugs)).toEqual(['a']);
    const payload = await readJson(path.join(notesDir, 'notes.json'));
    expect(payload).toHaveLength(1);
    expect(payload[0].slug).toBe('a');
    const manifest = await readJson(path.join(notesDir, 'manifest.json'));
    expect(manifest.note_count).toBe(1);
    expect(manifest.version).not.toBe('old');

    // 详情文件与音频：被移除的必须消失，保留的必须还在
    const details = (await readdir(path.join(notesDir, 'detail'))).sort();
    expect(details).toEqual(['aaa111.json']);
    const audioLeft = await readdir(audioDir);
    expect(audioLeft).toEqual([audioName('aaa111')]);
  });

  it('deny 永远优先于 allow（allow 里写了也不放行）', async () => {
    const { notesDir, audioDir } = await makeArtifacts();
    const policy = { ...allowlistPolicy, allow: ['a', 'b', 'c'], deny: ['b'] };
    const result = await enforcePolicy({ notesDir, audioDir, policy });
    expect(result.removed.map((r) => r.slug).sort()).toEqual(['b', 'c']); // c 仍被 tag_deny 挡下
  });

  it('dry-run：只报告不写文件', async () => {
    const { notesDir, audioDir } = await makeArtifacts();
    const before = await readFile(path.join(notesDir, 'notes.json'), 'utf8');
    const result = await enforcePolicy({ notesDir, audioDir, policy: allowlistPolicy, dryRun: true });
    expect(result.dryRun).toBe(true);
    expect(result.removed).toHaveLength(2);
    expect(await readFile(path.join(notesDir, 'notes.json'), 'utf8')).toBe(before);
  });

  it('全部授权时 noop：不重写任何文件', async () => {
    const { notesDir, audioDir } = await makeArtifacts();
    // 全授权 = allow 全部且清空 tag_deny（c 带「私密」tag，默认策略仍会挡下）
    const policy = { ...allowlistPolicy, allow: ['a', 'b', 'c'], tag_deny: [] };
    const result = await enforcePolicy({ notesDir, audioDir, policy });
    expect(result.noop).toBe(true);
    expect((await readJson(path.join(notesDir, 'manifest.json'))).version).toBe('old');
  });

  it('未知模式报错，不静默放行', async () => {
    const { notesDir, audioDir } = await makeArtifacts();
    await expect(enforcePolicy({ notesDir, audioDir, policy: { ...legacyPolicy, mode: 'weird' } })).rejects.toThrow('未知发布模式');
  });

  it('previewPolicy：只读预览将移除的清单', async () => {
    const { notesDir } = await makeArtifacts();
    const preview = await previewPolicy({ notesDir, policy: allowlistPolicy });
    expect(preview.mode).toBe('allowlist');
    expect(preview.total).toBe(3);
    expect(preview.wouldRemove.sort()).toEqual(['b', 'c']);
  });
});
