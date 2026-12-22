# 贡献指南

感谢你为 uRead 项目做出贡献！我们欢迎所有形式的贡献，包括新功能、bug修复、文档改进等。

## 克隆与本地环境

仓库历史包含多年的公开产物（电子书、封面、截图），完整克隆体积很大。日常开发请用浅克隆：

```bash
git clone --depth 1 https://github.com/zhubao315/uRead.git
cd uRead
npm ci
```

需要完整历史（例如排查旧提交）时再 `git fetch --unshallow`。

## 如何贡献

### 1. Fork 项目
首先，将 uRead 项目 fork 到你自己的 GitHub 账户下。

### 2. 创建特性分支
```bash
git checkout -b feature/amazing-feature
```

### 3. 提交更改
确保你的代码遵循项目的编码规范：

- 使用 TypeScript 编写代码
- 遵循 ESLint 配置
- 添加适当的注释和文档
- 编写测试（如果适用）

### 4. 运行代码检查
在提交之前，确保通过所有检查：
```bash
npm run lint
npm run format
```

### 5. 测试你的更改
运行构建命令确保一切正常：
```bash
npm run build
```

单元测试与端到端测试：

```bash
npm test
npm run test:e2e
```

e2e 的交付截图默认写到 gitignored 的 `test-results/screenshots/`；只有需要更新 `docs/design/` 引用的截图时才运行 `UPDATE_SCREENSHOTS=1 npm run test:e2e`，并把 `screenshots/` 的变更单独提交。

### 6. 提交更改
```bash
git commit -m "Add amazing feature"
git push origin feature/amazing-feature
```

### 7. 创建 Pull Request
在你的 GitHub 仓库页面创建 Pull Request，详细描述你做的更改。

## 开发环境设置

### 前置条件

- Node.js 26+ 与 npm（`package.json` 的 `engines` 要求）
- Hugo Extended 0.168+：`npm run docs:build` / `npm run docs:check` 需要它（普通 Hugo 会因 SCSS 构建失败）
- Python 3：`npm run books:build` 通过 `book-library/build.py` 构建 EPUB/PDF 书库

### 安装依赖
```bash
npm ci
```
`npm ci` 严格按 `package-lock.json` 安装，避免本地依赖版本与 CI 漂移；新增依赖时再显式更新 lockfile。

### 启动开发服务器
```bash
npm run dev
```

### 构建生产版本
```bash
npm run build
```

## 代码风格

- 使用 Prettier 格式化代码
- 遵循 ESLint 规则
- 保持一致的命名约定
- 添加必要的类型注解

## 提交信息格式

请使用清晰的提交信息，遵循以下格式：
```
type(scope): description

body (可选)

footer (可选)
```

类型包括：
- `feat`: 新功能
- `fix`: Bug 修复
- `docs`: 文档更新
- `style`: 代码格式调整
- `refactor`: 代码重构
- `test`: 测试相关
- `chore`: 构建过程或辅助工具的变动

## 报告问题

如果你发现 bug 或有功能建议，请在 GitHub Issues 中创建新 issue。

## 许可证

通过贡献代码，你同意你的贡献将在 MIT 许可证下发布。