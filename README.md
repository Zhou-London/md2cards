# md2cards

将 Markdown 文档智能分页并渲染为固定长宽比高清阅读卡片图片的纯 CLI 工具。

视觉体系完全基于 **HeroUI v3（`@heroui/styles` + Tailwind CSS v4）**，内置完善的 **KaTeX 数学公式**、**Mermaid 矢量图表**、**GitHub 提示块（Alert）** 与 **Highlight.js 代码高亮**支持，全流程调用本机浏览器离线渲染。

---

## 核心特性

- **HeroUI v3 视觉规范**：直接复用 `@heroui/styles` 原生 OKLCH 设计系统与组件样式（`Card`、`Surface`、`Table`、`Alert`、`Chip`、`ProgressBar`、`Separator`），并在本地编译缓存 CSS，离线秒级出图。
- **完备的 LaTeX 数学公式支持**：
  - 支持行内 `$...$`、`\(...\)` 与块级 `$$...$$`、`\[...\]`。
  - 支持无外层 `$$` 的裸环境块（如 `\begin{align}...\end{align}`、`\begin{equation}...\end{equation}`、`\begin{aligned}...` 等）。
  - 自动保护表格中的管道符 `|` 与双竖线范数 `\|`（表格内可直接写 `$q_\phi(z|x)$`、`$||x||_2$` / `$\|x\|_2$`）。
  - 支持行内公式自然折行、带 `\tag{1}` 编号的块级公式防重叠缩放、以及一级标题中含公式的页眉渲染。
  - 内置常用宏：`\R`、`\N`、`\Z`、`\Q`、`\C`、`\E`、`\Var`、`\Cov`、`\argmax`、`\argmin`、`\dd`。
- **Mermaid 矢量图表**：自动识别 ```` ```mermaid ```` 代码块，按 HeroUI 配色渲染为高清矢量 SVG 并自动适配卡片高度。
- **GitHub 风格提示块**：自动将 `> [!NOTE]`、`> [!TIP]`、`> [!IMPORTANT]`、`> [!WARNING]`、`> [!CAUTION]` 转换为 HeroUI `Alert` 卡片。
- **智能 DOM 排版与分页**：基于真实像素高度动态切分卡片，自动避免孤立标题或引导句落单，支持长段落、列表、超长代码块（自动附加 `CONT.` 续页标签）及超长提示块的优雅跨页拆分。

---

## 环境要求与安装

### 环境要求

- **Node.js**：建议 v18 及以上
- **系统浏览器**：本机已安装 Chrome、Edge 或 Chromium（无需额外下载 Puppeteer 内置浏览器；如安装在非默认路径，可通过 `--browser` 指定）

### 安装依赖

```bash
cd md2cards
npm install
```

如需在任意目录下直接使用 `md2cards` 命令，可执行全局链接：

```bash
npm link
```

---

## 快速开始

```bash
# 基本用法（默认 3:4 比例、1080px 宽度、@2x 清晰度）
node md2cards.mjs path/to/article.md

# 通过 npm script 运行
npm run render -- path/to/article.md

# 若已执行 npm link
md2cards path/to/article.md
```

默认会在输入 Markdown 文件同级目录下创建 `<文件名>_cards/` 文件夹，并按页码输出 `01.png`、`02.png`…（重新渲染时会自动清理同前缀的旧卡片图片）。

### 常用场景示例

```bash
# 9:16 竖屏长卡片（适合手机/短视频封面）
node md2cards.mjs note.md -r 9:16

# 16:9 横屏演示卡片，1920px 宽，遇到 <= 2 级标题强制换页
node md2cards.mjs note.md -r 16:9 -w 1920 --split-heading 2

# 遇到 Markdown 分隔线 (---) 时强制换页
node md2cards.mjs note.md --split-hr

# 无外框电子书整页模式 + 隐藏页眉与页脚
node md2cards.mjs note.md --frameless --no-header --no-footer

# 输出 WebP 格式并自定义输出目录与文件前缀
node md2cards.mjs note.md -o ./out --format webp --quality 90 --prefix card_

# 保留中间渲染 HTML 便于在浏览器里检查样式与分页
node md2cards.mjs note.md --debug-html
```

---

## 命令行选项

| 选项 | 简写 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `--out <dir>` | `-o` | `<md同目录>/<文件名>_cards` | 指定图片输出目录 |
| `--ratio <W:H>` | `-r` | `3:4` | 固定卡片长宽比，支持 `:`、`/`、`x`（如 `9:16`、`4:5`、`16:9`、`1:1`） |
| `--width <px>` | `-w` | `1080` | 输出图片最终像素宽度（最小 `200`） |
| `--scale <n>` | `-s` | `2` | 渲染清晰度倍率 DPR（`1`–`4`） |
| `--font-size <px>` | `-f` | 自适应 | 正文逻辑字号（`10`–`40`，3:4@1080px 默认为 `16.5`） |
| `--frameless` | — | `false` | 无外框模式，卡片铺满整张图片 |
| `--no-header` | — | `false` | 隐藏第 2 页起顶部的运行标题栏 |
| `--no-footer` | — | `false` | 隐藏底部阅读进度条与页码胶囊 |
| `--split-hr` | — | `false` | 遇到 Markdown 分隔线（`---`）时强制换页 |
| `--split-heading <n>` | — | `0` | 遇到 `<= n` 级标题时强制换页（如 `2` 表示 H1/H2 换页，`0` 关闭） |
| `--title <text>` | — | 首个 H1 或文件名 | 自定义顶部运行标题（支持内联公式与行内代码） |
| `--prefix <str>` | — | 空 | 输出文件名前缀（如 `slide_` 生成 `slide_01.png`） |
| `--format <fmt>` | — | `png` | 输出格式：`png`、`jpeg`、`webp` |
| `--quality <1-100>` | — | `92` | `jpeg` / `webp` 压缩质量 |
| `--browser <path>` | — | 自动检测 | 手动指定本机 Chrome / Edge 可执行文件路径 |
| `--debug-html` | — | `false` | 在输出目录保留 `_debug.html` 便于调试 |
| `--help` | `-h` | — | 显示帮助信息 |

---

## Markdown 扩展语法指南

### 1. 数学公式

- **行内公式**：`$E = mc^2$` 或 `\(C_t = f_t \odot C_{t-1}\)`（货币区间如 `$50/$100` 或转义 `\$100` 不会被误判为公式）
- **块级公式**：`$$...$$`、`\[...\]`，或直接书写裸 LaTeX 环境：

```markdown
\begin{align}
\nabla_\phi \E_{z \sim q_\phi(z|x)}[f(z)] &= \E_{\varepsilon \sim \mathcal{N}(0, I)}\big[\nabla_z f(z) \cdot \nabla_\phi g(\phi, x, \varepsilon)\big] \tag{1}
\end{align}
```

- **表格内公式**：可直接在单元格内使用 `|` 与 `\|`，无需手动替换为 `\vert`：

```markdown
| 项 | 公式 |
| --- | --- |
| 条件概率 | $q_\phi(z|x)$ |
| 二范数 | $\frac{1}{2\sigma^2}\|x - \hat{x}\|_2^2$ |
```

### 2. Mermaid 图表

直接编写标准 `mermaid` 代码块即可渲染为矢量图（仅在文档包含 Mermaid 块时按需加载本地脚本，不影响普通文档渲染速度）：

````markdown
```mermaid
flowchart LR
    A["输入 x"] --> B["编码器"]
    B --> C["隐变量 z"]
    C --> D["解码器"]
```
````

### 3. GitHub 风格提示块（HeroUI Alert）

支持 `NOTE`、`TIP`、`IMPORTANT`、`WARNING`、`CAUTION` 五种类型，首行可追加自定义标题（标题同样支持行内公式与代码）：

```markdown
> [!TIP] 核心直觉
> 重参数化把随机性从网络参数中解耦出来，使梯度能够顺畅反传。
```

### 4. 手动强制分页

在 Markdown 任意位置单独一行写入以下注释即可在该处强制换页：

```markdown
<!-- pagebreak -->
```

### 5. 本地图片

支持相对 Markdown 文件路径的本地图片（如 `![图例](images.jpg)`）以及网络图片，图片会自动缩放以适应卡片内容区高度。

---

## 目录结构

```text
md2cards/
├── md2cards.mjs         # CLI 入口、参数解析、Puppeteer 截图调度
├── lib/
│   ├── markdown.mjs     # Markdown / KaTeX / Alert / Mermaid / HeroUI 结构解析
│   ├── heroui-css.mjs   # Tailwind CSS v4 + @heroui/styles 离线编译与缓存
│   ├── template.mjs     # HeroUI v3 卡片 HTML 模板与排版样式
│   └── paginate.js      # 浏览器端 Mermaid 渲染、公式缩放与智能分页引擎
└── package.json
```
