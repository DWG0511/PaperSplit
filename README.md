# PaperSplit · 三栏版 + 飞牛 fnOS 应用

把 A3 试卷拆成 A4 的网页工具。基于 [TwoBall/PaperSplit](https://github.com/TwoBall/PaperSplit)（原版仅支持两栏）改造：**新增三栏分割**，并打包成可手动安装的飞牛 fnOS `.fpk` 应用。所有裁切与导出都在浏览器内存中完成，试卷不上传服务器。

![三栏界面预览](docs/preview-3col.png)

## 相对原版的改动

| 改动 | 说明 |
| --- | --- |
| **三栏分割** | A3 一页切成 3 张 A4。右侧「分栏方式」选「三栏（A3 → 3 页 A4）」后出现 2 条红色切割线，可各自拖动 |
| **智能识别切割线** | 切换栏数时自动分析页面纵向空白，把切割线贴合到栏间空隙，避免切掉首字；也可点「智能识别切割线」手动重算 |
| **切割线互不穿越** | 两条线拖动时自动夹紧，保持最小间距 |
| **导出页数提示** | 底部显示「n 页 A3 × 3 栏 → 输出 3n 页」 |
| **离线可用** | 图标字体（`material-icons` 改为本地依赖）与 PDF.js Worker 全部本地化。原版从 Google Fonts / unpkg CDN 加载，内网或国内网络会加载失败 |
| **飞牛 fnOS 打包** | 新增 `fnos/` 静态服务与 `fnos-fpk/` 打包工程，产出 `PaperSplit-1.1.0-fnos.fpk` |
| **端到端测试** | `test/e2e.mjs`、`test/extract.mjs`（puppeteer-core 驱动，校验切割与导出结果） |

原版能力保持不变：视觉化拖动分割、密封线去除（奇左偶右智能默认）、批量套用（同类页 / 所有页）、三种导出尺寸（标准 A4 等比留白 / 拉伸填满 / 原始裁剪尺寸）。

## 安装（飞牛 fnOS）

1. 打开飞牛「应用中心」→ 左下角「手动安装」→ 上传 [`release/PaperSplit-1.1.0-fnos.fpk`](release/PaperSplit-1.1.0-fnos.fpk)。
2. 安装向导里确认端口（默认 `7801`，被占用就改一个）。
3. 装完桌面出现图标，也可直接访问 `http://NAS地址:7801/`。

应用会自动安装 `nodejs_v22` 运行时（用于托管静态页面），无需 Docker。

> 该包为未签名包（`fnpack build --nosign`）。手动安装时若提示来源未知/未签名，确认继续即可；若系统强制校验签名，需用飞牛开发者证书重新签名（见下文）。

## 使用要点（三栏）

1. 上传 A3 PDF 或图片（拖拽即可）。
2. 「分栏方式」选**三栏**，页面自动识别两条切割线位置。
3. 位置不准就拖红线微调（手柄上的 1 / 2 表示第几条线），或点「智能识别切割线」重算。
4. 需要去掉密封线时点「去除密封线」（奇数页默认在左，偶数页默认在右）。
5. 用「同类页 / 所有页」批量套用，再「导出为 PDF (A4)」。

三栏切出的单页约 140mm 宽，比 A4 窄，导出尺寸建议用「标准 A4（等比留白）」，打印不会变形；想铺满可选「拉伸填满」。

## 本地开发与重新打包

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # 产物在 dist/
```

```powershell
# 仓库根目录执行，一键出 fpk
powershell -File fnos-fpk\build.ps1
```

打包脚本依次执行：构建前端 → 同步 `dist/` 到 `fnos-fpk/PaperSplit/app/site/` → 复制 `fnos/server.cjs` → 压缩站点图标 → `fnpack build --nosign`，产物为根目录 `PaperSplit.fpk`。

打包工具优先取 `tools/fnpack.exe`，否则用 PATH 中的 `fnpack`。仓库未附带二进制，可从[飞牛开发者文档](https://developer.fnnas.com/docs/cli/fnpack)下载。

## 目录结构

```
.
├── index.html, style.css       前端页面与样式（Vite 入口）
├── src/                        前端逻辑：viewer / editor / exporter / file-handler / state / dom / main
├── public/                     静态资源（favicon）
├── fnos/server.cjs             零依赖 Node 静态服务（仅用内置模块），由 fpk 的 cmd/main 拉起
├── fnos-fpk/
│   ├── build.ps1               一键打包
│   └── PaperSplit/             fpk 工程：manifest / config / cmd / wizard / app(ui, server.cjs)
├── test/                       puppeteer-core 端到端脚本
├── docs/preview-3col.png       界面预览
└── release/                    已构建的 fpk 成品
```

## 需要签名时

1. 在[飞牛开发者平台](https://developer.fnnas.com/)申请开发者私钥与证书。
2. 导入：`fnpack cert import -key developer.key -crt developer.crt`
3. 打包：`fnpack build --directory fnos-fpk/PaperSplit`（去掉 `--nosign`）

## 许可与致谢

- 原项目 [TwoBall/PaperSplit](https://github.com/TwoBall/PaperSplit)（MIT），本仓库保留其 `LICENSE`。
- 本仓库为派生版本，改动集中在三栏分割、离线化与 fnOS 打包；如需向上游贡献，建议只取 `src/` 下三栏相关改动提 PR。

---

以下为原版 README 原文：

<div align="center">
  <img src="public/favicon.png" alt="PaperSplit Logo" width="120" height="120">
  <h1>PaperSplit</h1>
</div>

**[English](#english) | [中文指南](#中文)**

<div id="english"></div>

## 📖 English

**PaperSplit** is a lightweight, privacy-focused web tool designed to split **A3 exam papers or documents into A4 format**. It runs entirely in your browser, ensuring your data remains private and secure.

### ✨ Key Features

*   **Smart Import**: Supports drag-and-drop for A3 PDFs or images (JPG/PNG).
*   **Visual Splitting**: Provides an intuitive red splitter line to manually adjust the cut position between pages.
*   **Seal Line Removal**:
    *   Dedicated "Remove Seal Line" mode.
    *   **Smart Detection**: Odd pages default to left, even pages default to right.
    *   Adjustable seal area that is automatically cropped during export.
*   **Batch Application**:
    *   **Apply to Same Type**: One-click apply settings to all Odd or all Even pages.
    *   **Apply to All**: Apply current configuration to every page.
*   **HD Export**: Generates high-quality A4 PDF documents using `jsPDF`, with selectable page-fit modes (standard A4 with margins, stretch-to-fill, or original crop size).
*   **Responsive Design**: Works perfectly on both PC and mobile devices.

### 🚀 Quick Start

#### 1. Install Dependencies
This project uses `npm` for dependency management.
```bash
npm install
```

#### 2. Start Development Server
```bash
npm run dev
```
Open the local URL shown in the terminal (usually `http://localhost:5173`).

#### 3. How to Use
1.  **Import**: Click "Select File" or drag your file into the workspace.
2.  **Adjust**:
    *   Move the **Red Line** to set the A4 split position.
    *   Click "**Remove Seal Line**" to add a cut-off area if needed (draggable).
3.  **Batch**: Use "Same Type" or "All Pages" buttons to apply your settings to other pages.
4.  **Export**: Click "Export as PDF (A4)" to download your processed file.

---

<div id="中文"></div>

## 🇨🇳 中文指南

**PaperSplit** (原 PDF Edit) 是一个基于 Web 的轻量级工具，专为将 **A3 格式的试卷或文档拆分为 A4 格式**而设计。它完全在浏览器端运行，确保数据隐私安全。

### ✨ 核心功能

*   **智能导入**：支持拖拽上传 A3 PDF 文件或图片（JPG/PNG）。
*   **可视化分割**：提供直观的红色分割线，可手动调整左右页面的分割位置。
*   **密封线处理**：
    *   支持“去除密封线”模式。
    *   **智能识别**：奇数页默认在左侧，偶数页默认在右侧。
    *   可拖动调整密封线范围，导出时自动裁切该区域。
*   **批量应用**：
    *   **同类页**：一键应用当前配置到所有奇数页或所有偶数页。
    *   **所有页**：一键应用到文档所有页面。
*   **高清导出**：基于 `jsPDF` 生成高质量的 A4 PDF 文档，并可选择导出尺寸适配方式（标准A4等比留白 / 拉伸填满 / 原始裁剪尺寸）。
*   **响应式设计**：完美适配 PC 和移动端操作，手机上也能轻松处理试卷。

### 🚀 快速开始

#### 1. 安装依赖
```bash
npm install
```

#### 2. 启动开发服务器
```bash
npm run dev
```
启动后，访问终端显示的本地地址（通常是 `http://localhost:5173`）。

#### 3. 使用流程
1.  **导入**：点击“选择文件”或直接拖拽文件到工作区。
2.  **调整**：
    *   移动红色**分割线**确定左右分页界限。
    *   若有密封线需要去除，点击“去除密封线”，调整灰色虚线区域。
3.  **批量**：调整好一页后，点击“同类页”或“所有页”将配置应用到其他页面。
4.  **导出**：点击底部的“导出为 PDF (A4)”，文件将自动下载。

---

## �️ Tech Stack / 技术栈

*   **Core**: Native JavaScript (ES6 Modules)
*   **PDF Processing**: `pdfjs-dist` (Rendering), `jspdf` (Generation)
*   **Styling**: CSS3 (Flexbox/Grid), Material Icons, Google Fonts
*   **Build**: Vite

## �📂 Project Structure / 项目结构

```
/
├── index.html          # Entry HTML
├── style.css           # Global Styles
├── vite.config.js      # Vite Configuration
├── src/                # Source Code
│   ├── main.js         # Entry Point
│   ├── state.js        # State Management
│   ├── dom.js          # DOM Elements
│   ├── file-handler.js # File Upload & Processing
│   ├── viewer.js       # Canvas Rendering
│   ├── editor.js       # Split/Seal Line Logic
│   └── exporter.js     # PDF Export Logic
└── DEPLOY.md           # Deployment Guide
```

## 📄 License



MIT License

## 📅 Changelog / 更新日志

### 2026-06-20 (Export Fit Modes / 导出尺寸适配)
- **Selectable Export Fit**: Added an "导出尺寸" selector with three modes — **Standard A4 (fit, with margins)** [default], **Standard A4 (stretch to fill)**, and **Original crop size (WYSIWYG)**. Dragging the split line off-center no longer forces non-A4 pages unless you choose WYSIWYG. 新增"导出尺寸"选择器：标准A4等比留白(默认)、标准A4拉伸填满、原始裁剪尺寸；切割线偏离中心也能稳定输出标准 A4。

### 2026-06-20 (Bug Fixes / 问题修复)
- **Render Race Fix**: `renderCurrentPage` now uses a render token to discard stale concurrent renders, and the window-resize handler is debounced (150ms) — no more duplicate canvases / overlapping guide lines when resizing or switching pages quickly. 修复窗口缩放、快速翻页时画布与辅助线重影的问题。
- **Unsupported File Handling**: File type is now validated *before* enabling controls; unknown formats show an alert and abort instead of leaving the UI half-enabled. `resetState` now also resets `isPdf`. 上传不支持的文件类型不再留下"半启用"状态。
- **Seal Line Symmetry**: Even-page default seal position corrected from `0.8` to `0.85`, symmetric with the odd-page `0.15`. 修正偶数页默认密封线位置，与奇数页对称。
- **Export Geometry**: Seal direction is now driven by `seal.type` (not its position relative to the split line), and the split point is clamped into the kept region — dragging a seal line across the split line can no longer leak the sealed area or produce inverted slices. 导出时密封方向由语义决定并钳制分割点，杜绝密封区外泄与反向切片。

### 2025-12-13 (Evening Update)
- **Bug Fix**: Fixed seal line drag jumping issue using delta-based calculation.
- **UX Improvement**: Auto-hide left thumbnail panel when no file is uploaded.
- **Config Adjustment**: Optimized default seal line position to 0.15/0.85 for better accuracy.

### 2025-12-13
- **Mobile Support**: Added touch event support for smooth split-line dragging on mobile devices.
- **UI Redesign**: Replaced split-line dots with an arrow handle (`↔`) for better visibility and usability.
- **Style Optimization**: Refactored `style.css` with cleaner structure and removed redundant code.
- **Branding**: Updated project icon and header logo.

