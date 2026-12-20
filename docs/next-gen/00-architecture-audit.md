# uRead 架构审计（Prompt 0 · 2026-12-20）

> 「下一代升级评估」Prompt 0 的交付物：先分析现状、只出文档不改代码（同轮的 P0 门禁整改见 CHANGELOG Unreleased）。
> 本文所有数字均为 2026-12-20 工作区与线上环境的**实测**，与评估文档不一致处以本文为准。

## 1. 入口与发布链路

| 链路 | 触发 | 关键步骤 |
| --- | --- | --- |
| CI 质量门禁（ci.yml） | push / PR → main | 版本一致性断言 → npm ci → 依赖审计 → typecheck → lint → aislop → test:coverage → build → **电子书授权门禁（本轮新增）** → 体积门禁 → E2E → Hugo 文档站 |
| 部署（deploy.yml） | push → main / 手动 | `npm run build` 13 步链 → GitHub Pages |
| 内容同步（auto-sync.yml） | 定时 | obsidian-vault → public/notes + book-library → 提交；`allow_all_legacy` 模式下 `APPROVE=1 publish:approve` 刷新审批基线 |

构建链（package.json `build`）：tsc → books:covers → vite build → copy-404 → sw:precache → build:publish-config → **books:build（授权门禁在此）** → books:index → notes:excerpts → homepage:snapshot → media:build → build:fallbacks → build:discovery → inject-analytics。

## 2. 数据流与耦合点

- **笔记**：vault → `sync-notes.mjs` → `public/notes/{notes.json(26MB,仅构建/导出), index.json(1.9MB), search-text.json(22MB,搜索时懒加载), manifest.json, backlinks.json}`；详情页按 `notes/detail/<content_hash>.json` 按需加载。
- **永久 ID**：`scripts/note-ids.mjs` + `id-map.json`；URL `/read/n-<16hex>`；改名按 content_hash 继承；旧中文地址客户端 Replace 跳转。**这是全站最强耦合点，任何重构不得触碰。**
- **书库**：`book-library/books/*.epub` → `build.py`（fail-closed 授权门禁 + 遗产冻结哈希锁）→ `dist/books/{catalog.json, library.html, reader.html, *.epub}`；`book_id = sha256(文件名)[:12]`，与清单 `published_id` 同源。
- **发布治理**：`publishing/policy.json`（mode=allow_all_legacy）+ `publish-policy.mjs`（默认拒绝逻辑已实现并有单测）+ `publish-check` / `publish-approve`（APPROVE=1 显式人工入口）。
- **前端不变量**：`tests/data/ui-invariants.test.ts` 强制 src/data 禁 localStorage、禁低对比度色、README 测试数自洽——README 数字是契约不是注释。

## 3. 资产盘点（实测）

- 1911 篇公开笔记；41 个书单（含豆瓣 2026 榜单 160/160 挂接）；10 个主题；1797 篇被引用反链；1559 项封面映射。
- 5 本电子书：线上 `/books/` 端点 200 可阅读+下载；4 本朱宝署名（清单 rights_basis「作者本人作品（待确认）」）+ 1 本《朱光潜作品集》（清单自述「第三方作品，来源与授权记录缺失」）。
- 305 个单元测试用例 / 45 个测试文件（有契约环境 304 passed + 1 跳过）。
- SEO/获客资产：逐页 title/description/canonical/OG/JSON-LD（Article+Book、ItemList）、sitemap（仅 n- 地址）、RSS（note_id）、分享卡片。

## 4. 体积与性能实测（评估文档数字已过时）

| 项 | 实测 | 说明 |
| --- | --- | --- |
| `.git` | **888M** | 评估文档说 579M——实际更大；EPUB 二进制进了 git 历史是主因 |
| `public/media` | 209M | Prompt 8 媒体治理题材 |
| `search-text.json` | 22M | 已懒加载（首次输入才拉），分片属 Prompt 4 |
| `index.json` | 1.9M | watch 轮询只拉这个 |

## 5. 风险登记册

| # | 风险 | 级别 | 状态 |
| --- | --- | --- | --- |
| R1 | 电子书授权门禁未落实（build.py 不过滤、检查脚本只读不阻断） | P0 | ✅ 本轮已修：fail-closed + 遗产冻结哈希锁 + CI 阻断 + growth-guard |
| R2 | 《朱光潜作品集》第三方作品、授权记录缺失（朱光潜 1986 年卒，中文财产权保护期至 2036 年末） | P0 | ⚠️ 待所有者逐本决定：批准补授权依据，或下架 |
| R3 | 原始 EPUB 在公开仓库可直接下载，且已入 git 历史 | P1 | ⚠️ 待所有者决定：历史重写属破坏性操作，不擅自执行 |
| R4 | `allow_all_legacy`：新笔记由工作流自动批准 | P2 | 默认拒绝机制已实现并有单测；切 allowlist 需所有者定名单，否则全站下线 |
| R5 | `.git` 888M 持续膨胀 | P2 | Prompt 8 题材（历史清理/媒体外置） |
| R6 | README 版本漂移（正文 0.34.5 vs package.json 0.35.0） | P3 | ✅ 本轮已修（中英两份） |

## 6. 兼容性红线（后续任何阶段不得违反）

1. note_id 与 `/read/n-<16hex>` 永久 URL；旧中文地址跳转行为。
2. `id-map.json` 的继承规则（content_hash → renamed）。
3. IndexedDB 本机数据（阅读进度、书单勾选）——data 层禁 localStorage 是站点不变量。
4. `publishing/approved-baseline.json` 基线格式（publish-check 依赖）。
5. `legacy-frozen.json` 只缩不增；冻结条目 sha256 变化 = 门禁失败。
6. 已批准内容的哈希与已发布笔记的公开地址。

## 7. 结论

- React SPA 公开门户结构健康（data/domain/views 分层 + ui-invariants 守卫 + 305 用例），**没有证据支持推倒重写**；Astro SSG 试点（Prompt 3）应在授权门禁闭环、且垂直切片收益明确后再评估。
- 变现漏斗（SEO→RSS→知识网络→书稿/赞助）的内容与流量层已就绪；本轮补齐的是其前置的**发布安全层**——没有它，漏斗越成功、未授权内容的曝光越大。
- 待所有者决策两件事：① 5 本书逐本批准/下架（R2 最急）；② `SUPPORT_URL` 赞助账号（src/config.ts 已留插槽，填上即生效）。

## 8. 事故记录：2026-12-20 误推送与恢复（复盘）

- **经过**：推送本轮 P0 治理时，`push_uRead_api.py`（本地磁盘 vs 远端树逐文件增量）所用本地基线停留在迭代 8（12-18 `2de46da7`），而 auto-sync 已于 12-19 07:40 提交 `22807ad3`（约 300 文件/3860 行）。脚本把远端的新内容当成「本地待推差异」，用过期旧版本批量覆盖——累计 609 个误提交（主体为 `public/notes/detail/*.json`），至 09:45 UTC 前后被人工终止。
- **止血**：终止推送进程（Contents API 单文件原子，无半成品文件）；批量取消排队 CI；Deploy 受 concurrency 组保护未把混合状态发布上线。
- **恢复**：Git Data API 原子恢复——恢复提交 `22b9a444` = 推送前基线 `22807ad3` 的树 + 本轮合法的 14 个文件；不改写历史；对 7183 个条目逐路径验证**零漂移**。本地随后 `git fetch && git reset --hard origin/main` 对齐。
- **根因整改**（均在仓库外的推送工具）：① 基线守卫——成功推送后记录远端 tip，下次运行若 tip 前进则拒绝推送，要求先对齐本地；② 大增量确认——单次 changed > 50 个文件时拒绝，须显式 `UREAD_PUSH_CONFIRM=large`。
- **教训**：① API 增量推送的前提是本地基线始终与远端对齐；存在自动化写入者（auto-sync）时，「本地较新」是伪命题；② 数百个单文件提交的批量推送应当在开头就报警，而不是靠人盯。
