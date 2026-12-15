# TMTab

TMTab 是极简、自适应、高可定制的 Chrome 新标签页扩展：支持**居中式布局**与**控制台布局**双预设布局，统一调节卡片背景透明度与毛玻璃效果，提供「番茄 / 深海 / 墨岩」三套浅深配色，集成时间、单行天气、多引擎搜索、优先高清品牌 Logo 的分组快捷方式与本地 JSON 备份恢复。采用 Manifest V3、React 19、TypeScript、Vite 8 与 Tailwind CSS 3，无需后端。

## 安装

需要 Chrome 120 或更新版本。本仓库不包含预构建发布包，请先在本地构建：

1. 安装 Node.js 24 与 npm。
2. 执行 `npm install` 与 `npm run build`，生成 `dist/` 目录。
3. 打开 `chrome://extensions`，启用右上角的“开发者模式”。
4. 点击“加载已解压的扩展程序”，选择 `dist` 目录。
5. 打开新标签页；如果 Chrome 询问是否保留新标签页更改，选择保留。

## 开发

```bash
npm install
npm run dev            # 网页预览
npm run dev:extension  # 扩展开发
npm run typecheck      # 类型检查
npm run lint           # ESLint
npm run build          # 类型检查并构建扩展
```

## 目录

- `manifest.json`、`index.html`：Manifest V3 配置与页面入口
- `src/`：应用入口、功能模块与共享服务
- `public/`：图标、背景、字体与静态资源
- `scripts/`：首屏构建与图标生成脚本
- `vite.config.ts`、`tsconfig*.json` 等：构建与开发配置

设置、快捷方式与本机图片保存在浏览器本机；可在设置中导出或恢复 JSON 备份。本项目不包含后端服务。
