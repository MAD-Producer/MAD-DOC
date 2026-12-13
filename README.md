# MAD DOC

MAD DOC 是 MAD Producer 麦德工坊旗下的 MAD·AMV 文献与技术资料项目，由 MAD Producer Studio 开发与维护。站点使用 VitePress 构建，并通过 EdgeOne Pages 发布。

**许可：** [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)

## 官方链接

- MAD Producer 国际站：https://madproducer.com
- MAD Producer 中国站：https://madproducer.cn
- Bilibili：https://space.bilibili.com/3546821106338121
- YouTube：https://www.youtube.com/@InfiniteTeamOfficial
- QQ 社群：https://qm.qq.com/q/LDaTG07qaC
- Discord：https://discord.gg/vmtJcs5nxk
- X：https://x.com/Infinite_Team_X
- GitHub：https://github.com/MAD-Producer/MAD-DOC

## 内容范围

当前建设范围：

1. MAD·AMV 定义、分类、术语与相关创作形式；
2. 日本 MAD、欧美 AMV 和中文社区发展史；
3. 素材管理、剪辑、合成、编码、插件、AI 辅助与工程归档。

暂缓建设：

4. 赛事与组织数据库；
5. 系统化制作教程。

## 编辑规范

### 公共页面

- 使用资料库或机构口吻，不使用个人博客式自述；
- 不在公共页面发布“欢迎投稿”“请补充”“下一轮任务”等内部工作信息；
- 不以单一社区观点作为全球通用定义；
- 事实、社区回忆、个人观点和待考证材料分别标记；
- 原始文章只作必要引用和原创摘要，不整篇复制无授权内容；
- 素材页不收录盗版下载、破解软件或规避平台审核的方法；
- 软件、平台规则和硬件要求须记录核验日期并优先引用官方文档。

### 英文版与翻译

- 中文原文保留在现有路径，英文页面位于 `pages/en/`，发布路径统一使用 `/en/` 前缀；
- 翻译须保留 Markdown、代码、图片路径、外部链接及原有段落结构；
- 用户名、账号名、网名和真人姓名保持原文；赛事、活动、组织与团队名称优先采用可核验的官方英文；
- 词表中的既有映射为强制规范。新发现的专有名词应记录英文形式、核验依据与复核状态，再纳入长期词表；
- 英文导航不得以中文正文或删节摘要代替完整英文页面；长篇档案应保留完整来源说明，并在可用时同时本地保存原始文件与配图。

### 来源登记

```yaml
title: 原始标题
creator: 作者或组织
published_at: YYYY-MM-DD
platform: Bilibili／百度贴吧／博客／组织官网／论文
url: 原始地址
archive_url: 合法网页存档地址
accessed_at: YYYY-MM-DD
language: zh-CN
topic: [定义, 历史, 工具]
source_type: primary | community | commentary
link_status: active | partial | dead | unchecked
local_summary: 不依赖原页面即可理解的原创摘要
limitations: 立场、样本、年代、争议与缺失附件
rights: 引用、本地保存和再利用条件
```

### 历史证据等级

- A：同期页面、原始文件、作者记录、组织档案或学术研究；
- B：参与者回忆、社区整理或后续专题文章；
- C：广泛流传但缺少原始材料，或不同来源说法不一致。

### 搜索引擎元数据（SEO）

每个页面的 canonical、hreflang、Open Graph／Twitter 卡片、JSON-LD 结构化数据和 sitemap 都由 `.vitepress/seo.ts` 在构建时自动生成，不需要手写 `<head>`。新增或修改页面时：

- `title` 写页面主题本身，站名由模板自动追加；`description` 用一两句话概括页面独有内容，前半句最重要；
- `keywords` 写 5—10 个读者实际会搜的词，用逗号分隔，中英文页面各写本语言的词；
- 中英文页面放在对应路径（`pages/x.md` 与 `pages/en/x.md`），构建会自动互相标注为翻译版本；
- 面包屑和栏目列表跟随侧边栏，新页面加进侧边栏即可；
- 首页 `## 常见问题 {#faq}` 下的 `### 问题` 与答案会生成 FAQPage 数据，修改时保持与正文一致；
- 正文不是 MAD Producer Studio 原创、许可不是 CC BY-SA 4.0，或是对外部资料的摘要时，在 frontmatter 的 `seo:` 中如实声明：

```yaml
seo:
  type: ScholarlyArticle        # 默认：tools/ 下为 TechArticle，其余为 Article
  original: en                  # 原作是英文、中文页为译文时填写
  author:                       # 真实作者；不填则为 MAD Producer Studio
    name: 原作者
    url: https://作者主页
  license: false                # 未声明许可写 false；其他许可写许可地址
  dateCreated: "2010"           # 原作写成时间（已知时）
  isBasedOn:                    # 摘要、转载或翻译的来源
    name: 来源名称
    url: https://来源地址
```

不要为了结构化数据补写页面上没有的作者、日期或事实。`npm run build` 结束时会运行 `scripts/seo-audit.mjs` 检查每个页面的元数据，未通过时构建失败。页面日期取自 Git 历史；构建平台只做浅克隆时，`prebuild` 会尝试拉取完整历史，失败则不输出日期。

## 维护路线

- 继续核验 MAD 吧新手导航及二级导航中的存活旧帖；
- 联系原作者确认旧教程图片、附件和工程文件的存档授权；
- 查找日本早期 MAD tape、1985 年视频 MAD 与静止画 M@D 的同期材料；
- 补充 2004—2008 年中文论坛、个人站和 MAD 吧早期页面；
- 建立 Bilibili BV／Opus ID、作者 UID、发布日期和存档地址的稳定映射；
- 建立外链巡检记录，不在公共页面显示内部待办清单；
- 后续作品数据库采用多维标签，不以单一“动画系／静止系”字段替代完整元数据。
- AI 专页按季度检查产品状态、平台标识规则和失效工具；保留旧 MAID 专栏为历史快照，不把模型排名写成长期结论；
- 继续收集 MAD／AMV 作者公开的 AI 工作流、工程说明和比赛申报案例，优先记录实际使用范围、授权与人工修改，而非只登记工具名称。

## 本地开发

### 环境要求

- Node.js 22 或更高版本；
- npm；
- Git。

克隆仓库并安装锁定版本的依赖：

```bash
git clone https://github.com/MAD-Producer/MAD-DOC.git
cd MAD-DOC
npm ci
```

启动开发服务器：

```bash
npm run dev
```

终端会显示本地访问地址。修改 `pages/` 中的 Markdown 或 `.vitepress/` 中的配置后，开发页面会自动更新。

### 构建与预览

生成生产文件：

```bash
npm run build
```

构建产物位于 `dist/`。发布前应在本地预览生产构建：

```bash
npm run preview
```

如果 `npm run build` 失败，不要部署旧的 `dist/`。先解决构建错误，并检查新增页面的站内链接、表格、移动端目录和外部来源。

## 部署到 EdgeOne Pages

本项目是纯静态 VitePress 站点，仓库根目录的 [`edgeone.json`](./edgeone.json) 已提供构建配置：

```json
{
  "buildCommand": "npm run build",
  "outputDirectory": "./dist"
}
```

### 从 GitHub 仓库部署

1. 登录 [EdgeOne Pages](https://pages.edgeone.ai/) 并选择从 GitHub 导入项目；
2. 授权并选择 `MAD-Producer/MAD-DOC`，Fork 使用者选择自己的仓库；
3. 将项目根目录设置为 `./`；
4. 选择 Node.js 22；
5. 确认构建命令为 `npm run build`；
6. 确认输出目录为 `dist` 或 `./dist`；
7. 开始部署，并在部署日志中确认 VitePress 构建完成；
8. 使用 EdgeOne 生成的预览地址检查首页、导航、搜索、深色模式和新增页面；
9. 需要自定义域名时，在项目的域名设置中添加域名并按控制台提示配置 DNS。

EdgeOne Pages 可以在 GitHub 分支产生新提交后自动构建。生产分支、预览分支和自动部署策略由仓库维护者在 EdgeOne 项目设置中决定，仓库不保存平台账号、项目 ID、API Token 或域名证书。

### 其他静态托管平台

任何能够执行 Node.js 构建并托管静态文件的平台都可以使用相同配置：

- 安装命令：`npm ci`
- 构建命令：`npm run build`
- 输出目录：`dist`
- Node.js：22 或更高版本

站点当前按域名根路径 `/` 构建。如果部署到 `https://example.com/MAD-DOC/` 这类子路径，需要在 `.vitepress/config.mts` 中设置对应的 `base`，再重新构建。

## 参与维护

发现资料缺失、事实错误、失效链接或站点问题时，可先提交 [Issue](https://github.com/MAD-Producer/MAD-DOC/issues)。如需直接补充或修订内容，可按以下流程提交 Pull Request：

1. Fork 本仓库并从最新 `main` 创建分支；
2. 修改或新增资料时保留原始来源、核验日期、适用范围和争议说明；
3. 不提交盗版素材、破解软件、失去授权的附件或个人敏感信息；
4. 运行 `npm run build`，确认构建通过；
5. 提交 Pull Request，并在说明中列出新增资料、主要来源和验证结果。

比赛规则、平台政策、软件版本和 AI 服务变化较快。相关修改应优先引用主办方、平台或项目官方页面，不以搜索摘要代替原文。

## 许可

除另有注明的第三方材料外，本项目整体采用 [Creative Commons Attribution-ShareAlike 4.0 International（CC BY-SA 4.0）](https://creativecommons.org/licenses/by-sa/4.0/) 许可。

转载、复制或改编本项目内容时，应注明 MAD Producer 麦德工坊及原始页面，并以 CC BY-SA 4.0 或兼容许可共享演绎内容。项目名称、组织名称与标识不因内容许可而自动授予商标使用权。完整说明见 [LICENSE.md](./LICENSE.md)。

## 目录

```text
.
├─ .vitepress/        # VitePress 配置与主题
├─ pages/
│  ├─ mad/            # 定义、分类、术语、比赛规范与现状研究
│  ├─ history/        # 历史、研究方法与旧史料
│  ├─ tools/          # 工具、素材、编码、插件与 AI
│  └─ resources/      # 来源索引
├─ edgeone.json
├─ package.json
└─ README.md
```
