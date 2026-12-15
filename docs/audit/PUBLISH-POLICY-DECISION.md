---
type: docs
title: uRead 发布策略审批包（PROMPT 2 §三–四 · 2026-12-15）
---

> **状态：终局确认（2026-12-15 用户二次确认「uRead 全开」）。** 当前生效策略为 `allow_all_legacy` 且为**长期正式决策**（D4）；下方 B/C 选项与执行预案作为未来改变主意时的现成路径存档，非待办。

## 1. 现状

- 公开笔记：**1760 篇**（全部来自私有 Obsidian vault `07-SOURCES/71-书籍`，全量同步）
- 音频：0（TTS 离线，无公开音频）
- 生效策略：`publishing/policy.json` → `mode: allow_all_legacy`（执行器显式 no-op）
- 执行器已就绪并实测：`scripts/apply-publish-policy.mjs`（allowlist 模式移除未授权笔记及关联音频；legacy 模式 no-op；7 项测试）

## 2. 内容分桶（启发式建议，见 PUBLICATION_INVENTORY.md）

| 桶 | 数量 | 说明 |
|---|---|---|
| PUBLIC | 1409 | 阅读 App 读书笔记（微信读书/阅读，含豆瓣等公开元数据） |
| APPROVED | 10 | 自有方法/洞察/框架类 |
| BOOK_CONTENT | 180 | AI 深度阅读生成（168）+ 经典著作关联（12）——版权与质量需逐条确认 |
| PRIVATE | 118 | 无来源信号，默认按私处理 |
| REVIEW | 43 | 信号不足，需人工归类 |

## 3. 选项与影响（全部 dry-run 实测）

| 选项 | 保留 | 移除 | 说明 |
|---|---|---|---|
| **A. 维持现状**（当前决策） | 1760 | 0 | `allow_all_legacy` 不变 |
| **B. PUBLIC+APPROVED 基线** | 1419 | **341** | 提案策略已生成：`docs/audit/proposed-policy-B.json`；dry-run 实测「将移除 341 篇（保留 1419/1760）」 |
| C. 自定义 | 按需 | 按需 | 从 `docs/audit/publication-inventory.json` 挑 slug 组 allow 列表，`--dry-run` 预览后定 |

**不可逆提示**：已被搜索引擎、第三方缓存或访问者保存的内容无法承诺全部撤回。移除只影响未来发布产物。

## 4. 批准后的执行步骤（预案，未执行）

1. `publishing/policy.json`：`mode` → `allowlist`，`allow` 填入批准清单（或引用基线文件）
2. `node scripts/apply-publish-policy.mjs`（先 `--dry-run` 复核数量与清单一致）
3. 同步过滤 `index.json` / `slugs.json` / `notes.json` / `manifest.json` / detail 文件 / 关联 audio
4. 重算 checksum；`npm run verify:release` + 完整测试
5. 检查孤立音频与失效引用；确认旧路由不再返回受限内容
6. 确认后续自动同步（auto-sync/lists-sync）沿用同一策略——执行器已在门禁链路中
7. CHANGELOG + 版本记录 + 部署

## 5. 决策记录

- **2026-12-15（用户）**：选 A，维持现状。理由记录于 GOVERNANCE.md 与 R5 报告 §5。
- **2026-12-15（用户，二次确认·终局）**：「uRead 全开」——维持 `allow_all_legacy` 全量公开为**正式长期决策**（非临时状态）。发布策略保持现状；本审批包（B/C 选项与执行预案）作为未来若改变主意时的现成路径存档，不作为待办。
- 本审批包生成后，任何时点改选 B/C 只需：批准 → 按 §4 执行。
