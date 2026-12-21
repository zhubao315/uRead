---
type: docs
title: SSG 试点评估（Prompt 3）
description: "用实测数据决策：Astro SSG 迁移是否值得做。结论：暂缓，保留 React+Vite，并给出重新评估的触发条件。"
---

**评估日期**：2026-12-21
**评估方法**：构建产物静态分析 + Playwright（Chromium 1.65）对**线上站点**的冷加载实测，不做任何推测性估算。
**红线约束**：不推倒重写 React；Astro SSG 仅试点；**收益不明则保留 React+Vite**。

## 1. 实测基线

### 1.1 首屏性能（线上站，2026-12-21，headless Chromium 冷加载）

| 页面 | LCP | load 完成 | 传输 JS | 传输总量 |
| --- | ---: | ---: | ---: | ---: |
| 首页 `/` | 968 ms | 928 ms | 94 KB | 104 KB |
| 笔记列表 `/read/` | 856 ms | 830 ms | 94 KB | 104 KB |
| 书单中枢 `/booklists/` | 668 ms | 646 ms | 94 KB | 104 KB |
| 搜索 `/find/` | 824 ms | 803 ms | 94 KB | 104 KB |

四个公开页 **LCP 全部低于 1 秒**，远低于 2.5 秒的「良好」阈值。注意这是从评估机到 GitHub Pages 的真实公网往返，含 DNS/TLS/服务器响应。

### 1.2 应用外壳体积（vite 构建产物，`verify:release` 同口径）

| 项 | 体积 | 预算 |
| --- | ---: | ---: |
| 初始 JS（gzip） | 93.2 KB | 200 KB |
| 初始 CSS（gzip） | 8.4 KB | 50 KB |
| chunk 总数 | 34 | — |

入口 `index.js` 本体仅 13 KB gzip；大头是 React vendor（216 KB raw）与路由（40 KB raw），均被 vendor 拆分长期缓存。重量级视图（笔记详情 28 KB、资料库 store 28 KB 等）全部懒加载，不进首屏。

### 1.3 首屏数据关键路径

首页渲染只依赖 `publishing/homepage-snapshot.json`（**8.3 KB**，构建期生成）；快照缺失才回退 1.9 MB 的 `notes/index.json`。书籍聚合（361 KB）与策展配置是后台增强，不阻塞首屏。数据路径已经是「快照优先、增强后置」的形态。

## 2. 迁移红线依赖清单

以下内容全部绑定在现有 React 应用外壳上，推倒重写将逐一破坏或需要重建：

1. **永久 URL 体系**：`/read/n-<16hex>` 路由、旧地址 Replace 收敛、`BooklistDetailRedirect` 兼容跳转；
2. **SEO 注入管线**：`make-fallback-pages.mjs` 的逐页 title/description/OG/canonical/JSON-LD（Article + ItemList）已接入 CI 与部署；
3. **离线能力**：Service Worker 预缓存首屏 JS/CSS（构建期注入真实哈希），断网时首页仍可渲染；
4. **搜索懒加载**：search-text.json 按需抓取，不进初始包；
5. **本机数据层**：书单进度、阅读偏好、软删除回收站等 localStorage/IndexedDB 逻辑（318 项测试的覆盖面）；
6. **管理工作台**：与公开站共用同一外壳与数据层，重写等于同时重写两套产品。

## 3. 方案对比

| 方案 | 成本 | 风险 | 预期收益 |
| --- | --- | --- | --- |
| **A. 保留 React+Vite（现状）** | 0 | 0 | LCP 已 <1s；无新增收益需求 |
| B. 构建期预渲染公开页（应用不动，prerender 出静态 HTML） | 中：CI 需 headless 浏览器；预渲染与 SW/懒加载的兼容性要逐页验证 | 中：双产物路径易漂移，README 门禁与 docs 自检都要跟着改 | LCP 预计再降 100–300 ms（当前瓶颈不在 HTML→JS→渲染，公网 RTT 占大头）；SEO 已由 fallback 注入覆盖 |
| C. Astro 全量重写 | 高 | **触碰红线**：第 2 节六项依赖全部重建，测试基线作废重来 | 无实测支撑的「更快」；静态站对已 <1s 的 LCP 无边际意义 |

## 4. 决策

**选 A：保留 React+Vite，不做 SSG 迁移。**

理由（全部可核对）：

1. **收益不明**：实测 LCP 全页 <1s，方案 B 的可量化收益只剩百毫秒级，而成本是 CI 复杂度与双产物漂移风险——不满足「值得试点」的门槛；
2. **SEO 已有覆盖**：爬虫入口的 title/description/OG/canonical/JSON-LD 由 fallback 管线注入，不依赖客户端渲染；
3. **红线明确**：评估文档本身规定「收益不明则保留 React+Vite」，本次实测正是这个条件的触发情形。

### 重新评估的触发条件（满足其一再议）

- 真实用户监测（如接入 RUM 后）p75 LCP > 2.5 秒；
- 搜索控制台出现「页面渲染受阻/索引延迟」类告警且归因于客户端渲染；
- 内容规模增长 10 倍以上导致首屏数据快照超过 200 KB。

## 5. 本轮顺手完成的事

- 首屏实测脚本与口径记录在案（Playwright + content-length 汇总），未来复测可直接复用第 1.1 节方法；
- 确认首页数据关键路径健康：快照 8.3 KB 优先、增强数据后置，无需优化。
