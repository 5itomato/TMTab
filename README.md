# TMTab

TMTab 是本地优先、自适应的 Chrome 新标签页扩展（Manifest V3，最低支持 Chrome 120），默认简体中文，无需后端服务。

项目采用 React 19、TypeScript、Vite 8 与 Tailwind CSS 3 构建；生产产物将静态首屏与关键 CSS 内联至 `index.html`，在 Head 阶段同步应用已保存的布局、主题与外观变量，再由 React 原位水合接管交互。

> 版本变更记录见 [CHANGELOG.md](CHANGELOG.md)。

---

## 核心需求与能力边界

### 核心功能

- **双预设布局与统一卡片材质**
  - **居中式布局（`centered`）**：最大宽 780px 的连续玻璃工作面，居中呈现时间/日期、搜索框与按视口自动分页的常用网站网格；文件夹以不改变分页容量的悬浮层展开。
  - **控制台布局（`dashboard`）**：最大宽 1360px 的宽幅多栏卡片网格，顶部并排展示时间/日期、搜索与可选天气卡片，下方直接展开横排网站磁贴与分组卡片矩阵。
  - 顶栏与「设置 → 外观 → 布局模式」均可一键切换；两套布局的卡片表面统一由「背景透明度（0%–100%）」与「毛玻璃效果」实时控制。
- **主题、配色与背景**
  - 支持浅色、深色与跟随系统三种模式；提供「番茄（`horizon`）」「深海（`tide`）」「墨岩（`graphite`）」三套浅深色独立调校的高对比配色方案。
  - 支持内置三张风景壁纸（雾岸、远山、林间）、自定义本地图片上传（JPEG/PNG/WebP，单张 ≤ 10 MB / 2400 万像素，压缩后以 WebP 存入 IndexedDB）、纯色与渐变，支持遮罩、亮度与模糊调整。
  - 界面与时钟可分别配置有序字体栈；搜索框输入有效网址及网址编辑框自动采用 `monospace`。
- **搜索、短指令与键盘快速检索**
  - 内置 Google、必应、百度、DuckDuckGo、GitHub、YouTube 六种搜索引擎；支持在设置中添加最多 10 个本地自定义搜索引擎（含 `{query}` 模板与可选短指令）。
  - 支持 `!g`、`!b`、`!bd`、`!d`、`!gh`、`!yt` 及自定义短指令单次切换引擎，支持 HTTP(S) 网址直达、中文输入法组合保护与最多 6 条本地网站建议。
  - 页面空闲时按 `/` 聚焦搜索框；按 `Alt+K` 或点击顶栏「查找网站」按名称、网址或分组检索已保存站点。
- **常用网站、单层分组与图标规则**
  - 默认提供 6 个可编辑网站，支持新增、编辑、删除、清空后保留空列表、拖拽排序与叠放归组、右键或 `Shift+F10` 上下文菜单。
  - 图标显示优先级：自定义图标（上传位图 / 清洗后的本地 SVG）→ 高清品牌 Logo（内置 30 个品牌 SVG；新增或点击「刷新图标」时按需经 Simple Icons 获取并经 XML 白名单清洗后本地保存，正常打开新标签页零外部请求）→ 可选浏览器缓存图标（「设置 → 功能 → 快捷方式」，默认关闭）→ 精修文本图标（中文首字或 1–2 位拉丁简写）。
  - 可在添加网站弹窗中加入 Chrome 历史记录抽屉入口，查询本机浏览历史并一键固定到常用网站。
- **时间、日期与可选天气**
  - 本地时间与日期支持 24/12 小时制与 3 种日期格式，各页面模块均可独立开关显示。
  - 天气模块默认关闭，不自动联网；需在「设置 → 功能 → 天气」明确搜索城市、选择候选并开启后才查询 Open-Meteo 免费非商业接口（DWD ICON 模型，城市候选来自 GeoNames）。主视图为单行摘要，悬停或键盘聚焦显示数据有效时间、本机获取时间与来源说明。
- **本地存储、备份恢复与书签导入**
  - 设置与网站保存在 `chrome.storage.local`，上传位图保存在同源 IndexedDB，仅 `background.maskOpacity` 进入 `chrome.storage.sync` 外观同步白名单。
  - 支持在「设置 → 数据」导出完整 JSON 备份（默认文件名 `tmtab-backup-<timestamp>.json`，含设置、网站、分组与图片原字节，上限 50 MiB）并预览摘要后确认覆盖恢复。
  - 支持可选权限 `bookmarks` 的浏览器书签只读导入：仅在用户点击导入时请求权限，单次读取树后勾选导入为快捷方式副本，不修改或删除原始书签。

### 明确边界（不做项）

- 无后端服务、无账号登录、无广告、无资讯流、无遥测上报。
- 无后台 Service Worker、无内容脚本、无工具栏 popup 或独立 options 页面（全部交互收敛在 `index.html` 新标签页与页内设置抽屉）。
- 不包含待办事项功能（历史备份中的旧待办字段仅兼容读取并安全忽略）。
- 仅支持单层分组，不提供多级嵌套文件夹或自由坐标画布。

---

## 安装与更新（CRX 与 ZIP 双版本）

需要 **Chrome 120 或更新版本**（或其他基于 Chromium 120+ 的浏览器）。直接安装发布包不需要 Node.js。

每次正式发布均在 GitHub Releases 同时提供 **ZIP 压缩包** 与 **CRX 扩展程序包** 两种分发形态，统一以 `tmtab` 命名：

| 分发形态 | 文件名规范 | 适用场景 |
| -------- | ---------- | -------- |
| **ZIP 压缩包** | `tmtab-<version>.zip` + `.zip.sha256` | 推荐日常安装与本地更新：通过 Chrome 开发者模式「加载已解压的扩展程序」安装，所有平台通用。 |
| **CRX 扩展程序包** | `tmtab-<version>.crx` + `.crx.sha256` | 离线打包分发与归档：采用 Chromium CRX3 格式并由发布私钥签名（固定扩展 ID），适用于支持本地 `.crx` 拖入安装的 Chromium 浏览器或离线部署环境。 |

### 使用 ZIP 安装与覆盖更新（推荐）

1. 下载 `tmtab-<version>.zip`，解压到一个**长期固定目录**，确保该目录第一层直接包含 `manifest.json`（安装后请勿删除该目录）。
2. 打开 `chrome://extensions`，启用右上角的「开发者模式」。
3. 点击「加载已解压的扩展程序」，选择上一步包含 `manifest.json` 的目录。
4. 打开新标签页；若 Chrome 询问是否保留新标签页更改，选择保留。
5. **覆盖更新**：将新版 ZIP 解压覆盖到**原安装目录**，回到 `chrome://extensions` 点击 TMTab 的刷新按钮并刷新新标签页，即可保留扩展 ID 与全部本机数据（无需先卸载，也不要更换目录）。

### 使用 CRX 安装

1. 下载 `tmtab-<version>.crx`，打开 `chrome://extensions` 并开启「开发者模式」。
2. 将 `.crx` 文件拖入扩展管理页确认安装。
3. 若浏览器策略禁止非商店来源的 `.crx` 直接安装，请改用上述 ZIP 方式加载。

> 如需更换安装目录、完全卸载重装、切换浏览器配置或从网页预览迁移到扩展，请先在「设置 → 数据 → 导出备份」保存 `tmtab-backup-*.json`，再在新环境中导入恢复。

---

## 项目结构规划

仓库按「应用入口 → 业务特性 → 共享底座 → 样式与离线资产 → 构建/打包脚本 → 精简文档」分层组织，排除构建产物、依赖与签名私钥：

```text
TMTab/
├── manifest.json                   MV3 扩展清单（newtab 覆盖、权限、CSP、版本号）
├── index.html                      HTML 模板（构建时注入静态首屏、关键 CSS 与同步引导脚本）
├── package.json                    包名（tmtab）、版本号、npm 脚本与依赖声明
├── package-lock.json               依赖锁定文件
├── vite.config.ts                  Vite 8 + CRXJS + 首屏插件配置
├── tsconfig*.json                  TypeScript 严格项目引用配置
├── eslint.config.js                ESLint 规则
├── tailwind.config.ts / postcss.config.js
├── .gitignore                      忽略 dist/、release/、artifacts/、*.pem、*.crx 等本地产物
├── README.md                       项目需求、结构、构建发布与版本规范（本文档）
├── CHANGELOG.md                    按日期与版本记录变更
├── public/                         随包分发的离线静态资源
│   ├── assets/                     品牌矢量图标与横版 Logo SVG
│   ├── backgrounds/                内置三张 WebP 壁纸及署名
│   ├── fonts/                      内置 Outfit 拉丁字体与 OFL 许可证
│   ├── icons/                      16/32/48/128px 扩展图标
│   └── favicon* / icon-* / site.webmanifest
├── src/
│   ├── app/                        应用启动与入口层
│   │   ├── startup.ts              Head 同步脚本：读取首屏缓存并立即写入主题/布局/CSS 变量
│   │   ├── startup-content.ts      defer blocking="render" 脚本：修补首帧时间/布局类/快捷方式与壁纸
│   │   ├── main.tsx                首绘后延迟加载 React 行为
│   │   ├── render-app.tsx          统一顺序样式导入、hydrateRoot 与 Provider 组合
│   │   └── App.tsx                 主页面外壳与功能装配
│   ├── features/                   按业务领域垂直划分的功能模块（内部按 components/hooks/services 组织）
│   │   ├── background/             壁纸切换、图片解码与过渡
│   │   ├── clock/                  时钟与日期展示
│   │   ├── search/                 内置与自定义搜索引擎、指令解析与本地建议
│   │   ├── weather/                可选城市天气配置、请求与缓存
│   │   ├── workspace/              居中式 / 控制台双预设布局注册与几何样式
│   │   ├── quick-links/            常用网站、单层分组、分页、拖拽排序、图标规则与首屏渲染
│   │   ├── history/                Chrome 浏览历史抽屉
│   │   ├── quick-access/           已存网站键盘检索（Alt+K）
│   │   ├── settings/               页内四分类设置抽屉
│   │   ├── backup/                 JSON 备份导出、校验与恢复
│   │   └── bookmarks/              可选权限的浏览器书签只读导入
│   ├── shared/                     跨模块复用的基础设施
│   │   ├── components/             通用弹窗、按钮、品牌标识与顶栏控件
│   │   ├── contexts/               SettingsProvider、ThemeProvider
│   │   ├── hooks/                  字体、媒体查询、资源地址与启动就绪状态
│   │   ├── services/               StorageAdapter、DataRepository、StorageResource、AppearanceSync、AssetStore、首屏缓存
│   │   ├── constants/              存储键、默认值、外观范围与主题配色
│   │   ├── types/                  Settings 与主题类型定义
│   │   └── utils/                  字体栈、颜色、日期、HTML 转义与 class 工具
│   └── styles/                     tokens.css、globals.css、home.css、dashboard.css、quick-links.css、controls.css、animations.css
├── scripts/                        构建、打包与图标生成脚本
│   ├── startup-plugin.ts           Vite 构建插件：产出静态首屏 HTML、关键 CSS 与 startup*.js
│   ├── render-startup.tsx          构建期静态首屏渲染入口
│   ├── check-package.mjs           MV3 产物核验（清单、权限、CSP、首屏字节预算、零远程主机）
│   ├── package.mjs                 双版本打包脚本：输出 release/tmtab-<version>.{zip,crx} 与 SHA-256
│   └── generate-icons.mjs          品牌与扩展图标生成
```

> 公开主分支（`main`）遵循最小化仓库原则，仅保留源码、静态资产、核心构建/打包脚本与精简文档；本地构建目录（`dist/`）、发布归档（`release/`）、测试报告（`artifacts/`）及 CRX 签名私钥（`*.pem`）均通过 `.gitignore` 排除，不进入版本控制。

---

## 构建发布规范与版本号迭代规则

### 统一命名规范

- 所有 npm 包名、发布归档名与用户备份下载文件名统一使用 **`tmtab`**，不再使用历史命名 `tmt-tab` 或 `tmt_tab`：
  - ZIP 包：`tmtab-<version>.zip`、`tmtab-<version>.zip.sha256`
  - CRX 包：`tmtab-<version>.crx`、`tmtab-<version>.crx.sha256`
  - 备份导出文件：`tmtab-backup-<timestamp>.json`
- **兼容性边界**：为保证存量本机数据与历史 JSON 备份无感升级，内部存储与协议标识（`format: "tmt-tab-backup"`、IndexedDB 库名 `tmt-tab-assets`、锁与事件名 `tmt-tab:*`）保持不变。

### 双版本构建与发布流程（ZIP + CRX）

1. **同步版本号**：确认 `manifest.json`、`package.json`、`package-lock.json` 与 `CHANGELOG.md` 的目标版本一致。
2. **静态检查与验证**：
   ```sh
   npm run typecheck
   npm run lint
   ```
3. **构建并产出双版本发布包**：
   ```sh
   npm run package
   ```
   该命令依次执行 `tsc -b`、`vite build`、`scripts/check-package.mjs` 与 `scripts/package.mjs`，在 `release/` 下产出：
   - `release/tmtab-<version>.zip` + `release/tmtab-<version>.zip.sha256`
   - `release/tmtab-<version>.crx` + `release/tmtab-<version>.crx.sha256`
   - `release/tmtab-<version>-update.md`（若 `docs/UPGRADING.md` 存在）
4. **CRX 签名密钥管理**：
   - `scripts/package.mjs` 默认读取根目录 `dist.pem`（也可通过环境变量 `TMT_CRX_KEY=/path/to/key.pem` 指定），使用 Node 内置 `node:crypto` 生成标准 CRX3 并自检签名。
   - 首次打包且未提供私钥时会自动生成 2048 位 RSA 私钥；`*.pem` 已加入 `.gitignore`，**严禁提交私钥到仓库**。正式发布应长期复用同一私钥以保持 CRX 扩展 ID 不变。
5. **打标签并发布 GitHub Release**：
   - 在目标发布提交上创建对应标签 `v<version>`（如 `v1.0.0`），推送分支与标签后创建 GitHub Release，同时上传 `.zip`、`.zip.sha256`、`.crx`、`.crx.sha256` 四个资产，并在 Release Notes 中附带变更说明与 SHA-256 校验和。

### 语义化版本迭代规范（SemVer）

项目严格遵循 `MAJOR.MINOR.PATCH` 语义化版本规范，GitHub Release 正式版本线从 **`1.0.0`** 起步：

| 递增级别 | 示例 | 适用场景 |
| -------- | ---- | -------- |
| **PATCH（修订号）** | `1.0.0 → 1.0.1` | 向后兼容的缺陷修复、首屏渲染/样式修正、性能优化、校验或文档修订。 |
| **MINOR（次版本号）** | `1.0.0 → 1.1.0` | 向后兼容的功能新增（新布局/主题预设、新设置项、新交互能力），不破坏既有本地存储与旧 JSON 备份恢复。 |
| **MAJOR（主版本号）** | `1.x.x → 2.0.0` | 不向后兼容的数据结构/备份格式变更、架构级重构、最低浏览器版本提升或核心运行边界调整。 |

**版本一致性要求**：
- `manifest.json`（`version`）、`package.json`（`version`）、`package-lock.json`（根与 `packages[""].version`）必须保持完全一致（`npm run check:package` 会自动校验 `manifest.version === package.version`）。
- Git 标签使用 `vMAJOR.MINOR.PATCH`（如 `v1.0.0`），与 GitHub Release 版本号及产物文件名（`tmtab-1.0.0.zip`、`tmtab-1.0.0.crx`）一一对应。
- **发布历史基线说明**：早期内部开发阶段曾以 `v1.2.0` 与 `tmt-tab` 命名创建过初始 GitHub Release，现已统一发布命名为 `tmtab`，并将 GitHub Release 版本基线重新对齐至 `v1.0.0`（同步分发 ZIP 与 CRX 双包）。

---

## 开发与检查

开发基线为 **Node.js 24** 与 npm（锁定依赖见 `package-lock.json`）。Windows PowerShell 若限制执行 `npm.ps1`，可改用 `npm.cmd`。

```sh
npm ci                 # 安装锁定依赖
npm run dev            # 网页预览（http://127.0.0.1:5173）
npm run dev:extension  # 扩展开发模式（在 chrome://extensions 加载 dist/）
npm run typecheck      # TypeScript 类型检查
npm run lint           # ESLint 检查（--max-warnings 0）
npm run build          # 类型检查 + 生产构建到 dist/
npm run check:package  # 核验 dist/ 的 MV3 清单、权限、CSP、首屏预算与本地资源
npm run package        # 完整构建、核验并生成 release/tmtab-<version>.{zip,crx} 与校验文件
```

---

## Storage Config 规范示例

权威类型见 [Settings](src/shared/types/settings.ts) 与 [QuickLinkItem / QuickLinksRecord](src/features/quick-links/types.ts)。`tmt_settings` 保存版本 1 的完整设置，`tmt_quick_links` 保存版本 2 的根网站与单层分组记录。

下面展示规范化的 `tmt_quick_links` 存储结构示例：

```json
{
  "tmt_quick_links": {
    "schemaVersion": 2,
    "items": [
      {
        "kind": "link",
        "id": "example-github",
        "title": "GitHub",
        "url": "https://github.com/",
        "iconSource": "auto",
        "order": 0,
        "backgroundColor": "transparent",
        "iconSize": 32,
        "fontSize": 12
      },
      {
        "kind": "folder",
        "id": "example-work",
        "title": "工作",
        "order": 1,
        "backgroundColor": "#DCE5DE",
        "iconSize": 28,
        "fontSize": 12,
        "children": []
      }
    ]
  }
}
```

- 图标字段为 `iconAssetId`（IndexedDB 位图引用）、`iconSvg`（经 XML 白名单清洗的 SVG Data URI）与 `iconSource`（`auto` / `custom`），不持久化远程图标 URL。
- 开发时请通过数据服务修改记录，不要直接覆写存储键；用户数据迁移统一使用设置中的 JSON 备份与恢复。

---

## 常见问题

- **新标签页未生效**：确认 TMTab 已启用且加载目录根层包含 `manifest.json`；若装有其他新标签页扩展，在 Chrome 提示中选择保留 TMTab。
- **读取或保存失败**：保持页面开启并点击提示中的重试；检查磁盘空间或浏览器隐私策略是否限制扩展本地存储。
- **开发模式报连接失败**：`dev:extension` 需要开发服务保持运行；日常使用请执行 `npm run build` 生成独立的生产 `dist/` 后重新加载或刷新扩展。
