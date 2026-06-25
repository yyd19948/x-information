# X 信息过滤器

从 X (Twitter) 拉取内容，自动过滤低信息噪音，并按类别展示高价值帖子。

## 功能

- **信息评分**：基于篇幅、数据密度、结构化表达、互动量等维度打分 (0-100)
- **智能过滤**：默认只显示信息分 ≥ 45 的内容，可通过滑块调节
- **自动分类**：股票、技术、创业、财经、AI、产品
- **分类筛选**：点击标签按类别浏览
- **双模式**：未配置 API 时使用演示数据；配置后接入 X API v2

## 快速开始

无需安装依赖，仅需 Node.js 18+：

```bash
node server.js
```

浏览器打开 http://localhost:3000

## 接入 X API

1. 在 [developer.x.com](https://developer.x.com) 创建应用，获取 Bearer Token
2. 复制 `.env.example` 为 `.env`
3. 填入 `X_BEARER_TOKEN=你的token`
4. 重启服务

```env
X_BEARER_TOKEN=your_bearer_token
DEFAULT_QUERY=AI startup investing
MIN_SCORE=45
FETCH_LIMIT=50
```

## 评分逻辑简述

| 信号 | 影响 |
|------|------|
| 内容过短 (< 8 词) | 扣分 |
| 含链接、数据、分析型表达 | 加分 |
| 营销/垃圾模式 | 大幅扣分 |
| 高互动 (点赞/转发) | 加分 |

## API

```
GET /api/tweets?q=AI+startup&minScore=45&category=tech
GET /api/categories
```

## 技术栈

Node.js 内置模块 · 纯前端 HTML/CSS/JS（零 npm 依赖）

---

## 部署到 GitHub Pages（推荐，免费公网访问）

项目已配置 GitHub Actions，推送到 GitHub 后自动发布网页。

### 步骤

**1. 在 GitHub 创建仓库**

登录 [github.com/new](https://github.com/new)，创建仓库（例如 `x-information`），不要勾选 README。

**2. 推送代码**

在项目目录执行（把 `YOUR_USERNAME` 换成你的 GitHub 用户名）：

```bash
git init
git add .
git commit -m "Initial commit: X information filter"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/x-information.git
git push -u origin main
```

**3. 开启 GitHub Pages**

- 进入仓库 → **Settings** → **Pages**
- **Source** 选择 **GitHub Actions**
- 推送后 Actions 会自动运行，约 1–2 分钟完成

**4. 访问网站**

```
https://YOUR_USERNAME.github.io/x-information/
```

> GitHub Pages 为纯静态部署，使用浏览器端过滤与演示数据。如需接入 X API 实时数据，见下方 Render 部署。

---

## 部署到 Render（可选，支持 X API）

1. 推送代码到 GitHub
2. 登录 [render.com](https://render.com) → **New** → **Blueprint**
3. 连接 GitHub 仓库，Render 会读取 `render.yaml` 自动部署
4. 在 Render 控制台添加环境变量 `X_BEARER_TOKEN`
5. 获得公网地址，例如 `https://x-information-filter.onrender.com`

