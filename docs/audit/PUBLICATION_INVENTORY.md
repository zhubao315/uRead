---
type: docs
title: 公开内容清单（Publication Inventory）
---

生成时间：2026-12-15T07:21:54.053Z

- 公开笔记总数：**1760**（manifest note_count=1760，audio_count=0）
- Vault 来源：`zhubao315/obsidian-vault`（私有库全量同步产物）
- 当前发布策略：`allow_all_legacy`（no-op）。**切换白名单必须先经人工审批**（GOVERNANCE.md · D4 决策记录）。

## 诚实声明

- 本清单的 `suggested_bucket` 是**启发式建议**（按来源/类型标签），不是发布决定。
- 所有条目 `approval_status = PENDING_REVIEW`：历史上没有任何一篇经过逐条人工批准。
- 「技术上能移除」≠「用户同意移除」。切换前需要：清单复核 → 抽样审读 → 明确批准 → dry-run 比对。

## 分桶统计（建议）

| 桶 | 数量 | 含义 | 处置建议 |
| --- | --- | --- | --- |
| PUBLIC | 1409 | 阅读 App 读书笔记（微信读书/阅读，含豆瓣等公开元数据） | 抽样审读后可入白名单基线 |
| APPROVED | 10 | 自有方法/洞察/框架类 | 人工快速复核后入基线 |
| BOOK_CONTENT | 180 | AI 深度阅读生成 / 经典著作关联（版权与质量需确认） | 逐条人工审读，默认不进基线 |
| PRIVATE | 118 | 无来源信号/私人标签 | 白名单切换时默认移除 |
| REVIEW | 43 | 信号不足，无法启发式判断 | 人工归类 |

## 分桶依据（脚本内规则，可复核）

见 `scripts/generate-publication-inventory.mjs` 的 `suggestBucket()`；全量逐条数据在 `docs/audit/publication-inventory.json`（slug/URL/content hash/audio 关联/桶/审批状态）。

## 每桶样例（前 3 条）

### PUBLIC（1409）

- `B1-文学虚构__《1984》-乔治·奥威尔` · source=微信读书 · hash=dd5ffb2dceeb4639
- `B1-文学虚构__《1988：我想和这个世界谈谈》-韩寒` · source=微信读书 · hash=5334b4800cced444
- `B1-文学虚构__《1Q84》-村上春树` · source=微信读书 · hash=06557c0edd550f3c

### APPROVED（10）

- `B1-文学虚构__《百年文学中的北京》-张莉` · source=— · hash=4050c13501b8efb2
- `B1-文学虚构__∑ B1-文学虚构` · source=— · hash=5f7d3ad476e3669b
- `B2-实用技能__∑ B2-实用技能` · source=— · hash=b7393428b82c1a9a

### BOOK_CONTENT（180）

- `B1-文学虚构__《阿勒泰的角落》-李娟` · source=深度阅读生成（联网核查 + 模型知识） · hash=00d9885518e6bd06
- `B1-文学虚构__《白鹿原》-陈忠实` · source=深度阅读生成（联网核查） · hash=dcdaae8be89eb979
- `B1-文学虚构__《布鲁克林有棵树》-贝蒂·史密斯` · source=深度阅读生成（联网核查 + 模型知识） · hash=87a0bc738a661f69

### PRIVATE（118）

- `B1-文学虚构__《暗恋·橘生淮南》-八月长安` · source=— · hash=a7ed89c8f8a0542e
- `B1-文学虚构__《北京烟树》-侯磊` · source=— · hash=4e9f2817b4b9d049
- `B1-文学虚构__《欢乐颂》-阿耐` · source=— · hash=73a7cfd330579e29

### REVIEW（43）

- `B1-文学虚构__《菜穗子》-堀辰雄` · source=纸质书 / 北京联合出版公司 · hash=64956da0b8ed4bdb
- `B1-文学虚构__《聆听父亲》-张大春` · source=豆瓣 · hash=a96032bb8745aa20
- `B1-文学虚构__《认得几个字》-张大春` · source=豆瓣 · hash=d9f035f9ae862855

## 与发布执行器的关系

`scripts/apply-publish-policy.mjs`（allowlist 模式）读取人工批准的清单后执行过滤；
当前 `allow_all_legacy` 为显式 no-op。本清单是审批工作的输入，不是自动删除依据。
