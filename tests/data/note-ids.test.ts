import { describe, expect, it } from 'vitest';

import { buildIdMap, ID_PATTERN, newIdFor } from '../../scripts/note-ids.mjs';

describe('note-ids：永久公开 ID 的分配', () => {
  it('新笔记按 slug 确定性派生，同 slug 永远同 ID', () => {
    const id = newIdFor('B1-文学虚构__《1984》-乔治·奥威尔');
    expect(ID_PATTERN.test(id)).toBe(true);
    expect(newIdFor('B1-文学虚构__《1984》-乔治·奥威尔')).toBe(id);
    expect(newIdFor('另一个 slug')).not.toBe(id);
  });

  it('碰撞时换盐重算，仍确定且不重复', () => {
    const first = newIdFor('a');
    const second = newIdFor('a', new Set([first]));
    expect(second).not.toBe(first);
    expect(ID_PATTERN.test(second)).toBe(true);
    expect(newIdFor('a', new Set([first]))).toBe(second);
  });

  it('重跑同步复用旧 ID，不漂移', () => {
    const notes = [{ slug: 'B1-文学虚构__《三体》-刘慈欣', content_hash: 'h1' }];
    const { map } = buildIdMap(notes, null);
    const again = buildIdMap(notes, map);
    expect(again.map.by_slug[notes[0].slug]).toBe(map.by_slug[notes[0].slug]);
    expect(again.stats.reused).toBe(1);
    expect(again.stats.fresh).toBe(0);
  });

  it('改名（内容哈希不变）继承旧 ID 并记录 renamed 历史', () => {
    const before = buildIdMap([{ slug: 'B1-文学虚构__旧名字.md', content_hash: 'same' }], null);
    const oldId = before.map.by_slug['B1-文学虚构__旧名字.md'];
    const after = buildIdMap([{ slug: 'B1-文学虚构__新名字.md', content_hash: 'same' }], before.map);
    const newId = after.map.by_slug['B1-文学虚构__新名字.md'];
    expect(newId).toBe(oldId);
    expect(after.stats.inherited).toBe(1);
    expect(after.map.renamed).toEqual([{ id: oldId, from: 'B1-文学虚构__旧名字.md', to: 'B1-文学虚构__新名字.md' }]);
    // 旧 slug 不再占用（by_id 指向新 slug），避免反查歧义。
    expect(after.map.by_id[newId]).toBe('B1-文学虚构__新名字.md');
  });

  it('改名且改了内容：不猜测，分配新 ID，旧条目成孤儿', () => {
    const before = buildIdMap([{ slug: 'B3-认知成长__旧.md', content_hash: 'v1' }], null);
    const after = buildIdMap([{ slug: 'B3-认知成长__新.md', content_hash: 'v2' }], before.map);
    expect(after.stats.inherited).toBe(0);
    expect(after.stats.orphans).toBe(1);
    const newId = after.map.by_slug['B3-认知成长__新.md'];
    expect(newId).not.toBe(before.map.by_slug['B3-认知成长__旧.md']);
    expect(after.map.renamed).toEqual([]);
  });

  it('没有 content_hash 的笔记也能分配（只按 slug 派生）', () => {
    const { map } = buildIdMap([{ slug: 'X/无哈希.md', content_hash: '' }], null);
    const id = map.by_slug['X/无哈希.md'];
    expect(ID_PATTERN.test(id)).toBe(true);
  });
});
