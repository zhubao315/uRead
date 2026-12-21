/** 相关阅读：只用真实分类/标签做规则关联，匹配不到就明说，不编造「可能喜欢」。 */

export interface RelatedCandidate {
  slug: string;
  note_id?: string;
  title: string;
  category: string;
  tags: string[];
}

export interface RelatedNote extends RelatedCandidate {
  reason: string;
}

/**
 * 元标签剔除阈值：出现在超过这个比例的笔记里的标签视为「人人都有」的元标签
 * （如「类型/读书笔记」97%、「来源/阅读」97%），零区分度，不参与理由与排序。
 * 实测数据见 docs——1911 篇笔记里这两个标签几乎全量命中。
 */
const META_TAG_RATIO = 0.5;

export function relatedNotes(current: RelatedCandidate, pool: RelatedCandidate[], limit = 5): RelatedNote[] {
  const mine = new Set((current.tags ?? []).map((tag) => tag.toLowerCase()));
  // 文档频率：每个标签在池子里出现于多少篇笔记（含 current，与详情页全池一致）。
  const df = new Map<string, number>();
  for (const note of [current, ...pool]) {
    for (const tag of new Set((note.tags ?? []).map((t) => t.toLowerCase()))) {
      df.set(tag, (df.get(tag) ?? 0) + 1);
    }
  }
  const size = pool.length + 1 || 1;
  const scored = pool
    .filter((note) => note.slug !== current.slug)
    .map((note) => {
      // 有区分度的共享标签：我有的 ∩ 对方有的，且不是元标签；保留原大小写展示。
      const seen = new Set<string>();
      const shared: string[] = [];
      for (const tag of note.tags ?? []) {
        const lower = tag.toLowerCase();
        if (!mine.has(lower) || seen.has(lower)) continue;
        if ((df.get(lower) ?? 0) / size > META_TAG_RATIO) continue;
        seen.add(lower);
        shared.push(tag);
      }
      const sameCategory = !!current.category && note.category === current.category;
      // 越稀有的标签越能说明「为什么相关」——理由里优先展示。
      const distinctive = [...shared].sort((a, b) => (df.get(a.toLowerCase()) ?? 0) - (df.get(b.toLowerCase()) ?? 0));
      // 评分也按稀有度加权：人人共享的标签一文不值，独享标签才是强证据。
      const weight = distinctive.reduce((sum, tag) => sum + (1 - (df.get(tag.toLowerCase()) ?? 0) / size), 0);
      return {
        ...note,
        reason: distinctive.length
          ? `共享标签：${distinctive.slice(0, 2).join('、')}`
          : sameCategory ? `同分类：${note.category}` : '',
        score: weight * 10 + (sameCategory ? 1 : 0),
      };
    })
    .filter((note) => note.score > 0)
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title, 'zh-Hans-CN'))
    .slice(0, limit);
  return scored.map(({ score: _score, ...note }) => note);
}
