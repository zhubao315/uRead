---
type: docs
title: 当前项目状态（唯一基线）
weight: 5
menus:
  main:
    weight: 5
description: "uRead 当前状态的唯一基线：版本、真实能力、复核命令与已知限制。历史审计仅作时点快照。"
---

> 状态基准：本文件即当前基线。第 2 节的数字由 `scripts/project-status.mjs` 从产物生成
> （`npm run status:write` 刷新，单测核对），不手写。
> 本文件是「现在是什么样」的唯一入口。历史审计（`docs/audit/*`）只代表审计当天的代码，
> 不得作为当前待办清单使用——已有多次 AI 智能体读到旧文档后重做已完成功能的风险。

## 1. 一句话现状

uRead 是**本地优先的阅读与知识工作台**：个人数据只进浏览器 IndexedDB（八类 store，无账号、无服务端）；
公开内容是另一套**构建期生成的静态只读产物**，两者不共享写入路径。

## 2. 可复核数字

<!-- STATUS:FACTS -->
| 口径 | 真实值 | 复核命令 |
| --- | --- | --- |
| 版本 | 0.56.0 | `node -p "require('./package.json').version"` |
| 公开笔记 | 1911 篇 / 0 篇匹配音频 | `cat public/notes/manifest.json` |
| 公开栏目 | 10 主题 / 41 书单 | `cat public/lists/manifest.json` |
| 书库 | 5 本（approved 0 / 遗产冻结 5） | `cat book-library/distribution-manifest.json` |
| 深链回退 | 3936 条路由 | `npm run build:fallbacks`（与本块同一条公式） |
<!-- /STATUS:FACTS -->

单元测试数见 README §7（唯一出处，双环境口径在那里维护）。
工作区门禁：`cd .. && ROUND=74 bash scripts/quality_round.sh`；发布检查 `python3 scripts/release_check.py`；变异 `python3 scripts/mutation_check.py`。
音频：TTS 停机期间公开笔记无匹配音频；孤儿音频清单见 `publishing/PREVIEW.md` 工作流。

## 3. 真实能力清单

| 能力 | 状态 | 依据 |
| --- | --- | --- |
| 资料库 / 笔记 / 卡片 / 书单 CRUD | IMPLEMENTED | `src/data/repository.ts`、`tests/data/repository.test.ts` |
| IndexedDB 八类数据与 JSON 完整备份 | IMPLEMENTED | `src/data/db.ts`、`tests/data/ui-invariants.test.ts`（清空 store 数 === 8） |
| 全站搜索、URL 状态同步 | IMPLEMENTED | `src/components/Search.tsx`、`tests/components/search-and-state.test.tsx` |
| 公开笔记（浏览 / 搜索 / 音频 / 深链） | IMPLEMENTED | `src/views/PublicNotesView.tsx`、`public/notes/` |
| 主题阅读 / 书单推荐 | IMPLEMENTED | `src/views/PublicListView.tsx`、`public/lists/` |
| EPUB / PDF 静态书库 | IMPLEMENTED（PDF 用浏览器原生） | `book-library/reader.html`、`book-library/build.py` |
| 离线外壳 / 夜间模式 / 深链回退 | IMPLEMENTED | `public/sw.js`、`src/index.css`、`scripts/make-fallback-pages.mjs` |
| AI 摘要 / 知识抽取 / 推荐 | PLANNED | README 明确标注未实现；仓库无 AI Provider、无提示词、无模型调用 |
| 跨设备同步 / 知识复习 / 知识图谱 | PLANNED | 无对应 store、路由或测试 |
| EPUB 原文锚点回跳 | PARTIAL | 仅保存阅读位置 `lastLocation`，未做到选区→批注→锚点→回跳闭环 |
| 公开发布权限治理 | PARTIAL | 当前是全量公开 + 同步脚本；无逐篇授权、预览、撤回 |

## 4. 数据边界（务必区分）

1. **私人 IndexedDB**：只在你的浏览器里；八类 store；没有服务端。
2. **私有 Obsidian 仓库**：`zhubao315/obsidian-vault`（private）；token 只在环境变量。
3. **公开静态产物**：`public/notes/`、`public/lists/`、`public/audio/`、`book-library/books/`
   会随 Pages 发布，**不可收回**。
4. **本地缓存**：`.notes-cache/`、`.lists-cache/`、`.gitignore` 排除，装的是私有正文。

## 5. 已知限制（不要当 bug 反复查）

- 公开笔记没有 backlinks / graph view / transclusion；不迁 Quartz 的决定见 `IMPLEMENTATION_PLAN.md` 轮次 33。
- 栏目同步靠本机 cron，不是 webhook；页面 30 秒检查 manifest 版本。
- 公开产物偏重：`public/` 约 313 MiB（media 209 / notes 105）；媒体压缩是已识别的优化项。
- 真机触摸 / 横竖屏由 `MULTI_DEVICE.md` 人工验收；桌面与移动视口、离线、明暗与 axe 已由 Playwright e2e 自动覆盖。

## 6. 复核入口

应用：<https://zhubao315.github.io/uRead/>
发布：`.github/workflows/deploy.yml`（Pages Actions，main 分支触发）
历史：仓库根 `CHANGELOG.md`、工作区 `IMPLEMENTATION_PLAN.md`（轮次台账）
