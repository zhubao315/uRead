/**
 * 搜索相关性打分：命中位置越「正式」权重越高。
 *
 * 为什么需要：候选上千条时结果要截断（前 30 条），截断前必须排序，
 * 否则「标题正中关键词」和「只在摘录边角提到一次」混在一起。
 * 纯函数、无 IO：字段先由调用方小写化，这里只做 includes 求和。
 */

export interface RankedFields {
  title: string;
  author: string;
  tags: string;
  body: string;
}

/** 权重口径：标题 4、作者 2、标签 1、摘录/正文 1。改动需同步单测。 */
export const FIELD_WEIGHTS: Readonly<Record<keyof RankedFields, number>> = {
  title: 4,
  author: 2,
  tags: 1,
  body: 1,
};

/** 多词AND语义由调用方保证（先过滤后打分）；这里只算单个候选的总分。 */
export function fieldScore(fields: RankedFields, words: string[]): number {
  return words.reduce(
    (sum, word) => sum
      + (fields.title.includes(word) ? FIELD_WEIGHTS.title : 0)
      + (fields.author.includes(word) ? FIELD_WEIGHTS.author : 0)
      + (fields.tags.includes(word) ? FIELD_WEIGHTS.tags : 0)
      + (fields.body.includes(word) ? FIELD_WEIGHTS.body : 0),
    0,
  );
}
