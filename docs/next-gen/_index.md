---
type: docs
title: 下一代升级
description: "按《uRead 下一代升级评估》路线图产出的工作文档：架构审计、发布安全治理与后续阶段。"
---

本目录存放按《uRead 下一代升级评估》（Prompt 0–9 路线图）执行的工作文档。当前进度：Prompt 0 架构审计与 Prompt 1 发布安全治理（P0，电子书分发 fail-closed 门禁）已完成，见 [架构审计](./00-architecture-audit/)；Prompt 3 SSG 试点评估已完成（结论：实测 LCP 全页 <1s、收益不明，保留 React+Vite），见 [SSG 试点评估](./01-ssg-pilot-evaluation/)；性能批次进行中（实测基线 + 全文索引预取/缓存已落地），见 [性能批次工作记录](./02-performance-batch/)；Rust 基准验证已完成（结论：实测整体仅快 1.4×、绝对节省 <0.1s/次，不引入），见 [Rust 基准验证](./03-rust-benchmark/)；剩余阶段（AI 深化、UI/UX 第二批）按评估顺序推进。
