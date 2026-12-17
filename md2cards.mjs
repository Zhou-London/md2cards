#!/usr/bin/env node
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import puppeteer from 'puppeteer-core';
import { ensureHeroUiStylesheet } from './lib/heroui-css.mjs';
import { escapeHtml, renderMarkdown } from './lib/markdown.mjs';
import { buildHtmlDocument } from './lib/template.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const HELP_TEXT = `
md2cards — 将 Markdown（含 LaTeX 公式、Mermaid 图表、GitHub 提示块与代码高亮）渲染为固定长宽比阅读卡片（基于 HeroUI v3 视觉系统）

用法:
  node md2cards.mjs <input.md> [选项]

常用选项:
  -o, --out <dir>           输出目录（默认: <md同目录>/<文件名>_cards）
  -r, --ratio <W:H>         固定长宽比（默认: 3:4，可选如 9:16, 4:5, 2:3, 16:9, 1:1）
  -w, --width <px>          输出图片像素宽度（默认: 1080）
  -s, --scale <n>           渲染清晰度倍率 DPR（默认: 2）
  -f, --font-size <px>      正文逻辑字号（默认按卡片宽度自适应，3:4@1080px 为 16.5）
      --frameless           无外框模式（铺满整张图片，更偏电子书整页）
      --no-header           隐藏第 2 页起顶部的运行标题栏
      --no-footer           隐藏底部进度条与页码
      --split-hr            遇到 Markdown 分隔线 (---) 时强制换页
      --split-heading <n>   遇到 <= n 级标题时强制换页（例如 --split-heading 2）
      --title <text>        自定义顶部运行标题（默认提取首个一级标题或文件名）
      --prefix <str>        输出文件名前缀（默认空，即 01.png, 02.png...）
      --format <fmt>        图片格式: png（默认）| jpeg | webp
      --quality <1-100>     jpeg/webp 压缩质量（默认: 92）
      --browser <path>      手动指定 Chrome / Edge 可执行文件路径
      --debug-html          在输出目录保留渲染后的 HTML 便于调试
  -h, --help                显示此帮助信息

语法扩展支持:
  - 数学公式: $...$, $$...$$, \\(...\\), \\[...\\], 裸 \\begin{align}...\\end{align} 及表格内直接写 | 与 \\|
  - 流程图等: \`\`\`mermaid 代码块自动渲染为对应主题矢量图
  - 提示卡片: > [!NOTE] / [!TIP] / [!IMPORTANT] / [!WARNING] / [!CAUTION] 渲染为 HeroUI Alert 组件
  - 手动分页: 在 Markdown 任意位置单独一行写入 <!-- pagebreak --> 即可强制换页

示例:
  node md2cards.mjs ../lstm/lstm.md
  node md2cards.mjs ../VAE-Loss/loss.md -r 9:16
  node md2cards.mjs ../Reparam/Reparam.md -r 16:9 -w 1920 --split-heading 3
`;

function findSystemBrowser(customPath) {
  if (customPath) {
    if (!existsSync(customPath)) {
      throw new Error(`指定的浏览器不存在: ${customPath}`);
    }
    return customPath;
  }

  const candidates =
    process.platform === 'win32'
      ? [
          'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
          'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
          path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
          'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
          'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
          'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
        ]
      : process.platform === 'darwin'
        ? [
            '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
            '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
            '/Applications/Chromium.app/Contents/MacOS/Chromium',
          ]
        : [
            '/usr/bin/google-chrome',
            '/usr/bin/google-chrome-stable',
            '/usr/bin/chromium',
            '/usr/bin/chromium-browser',
            '/usr/bin/microsoft-edge',
          ];

  for (const p of candidates) {
    if (p && existsSync(p)) return p;
  }

  throw new Error(
    '未自动找到本机 Chrome 或 Edge 浏览器，请通过 --browser "<路径>" 手动指定。'
  );
}

function parseRatio(ratioStr) {
  const m = String(ratioStr).trim().match(/^(\d+(?:\.\d+)?)\s*[:/xX]\s*(\d+(?:\.\d+)?)$/);
  if (!m) {
    throw new Error(`无效的长宽比 "${ratioStr}"，请使用类似 3:4、9:16、16:9 的格式。`);
  }
  const w = Number(m[1]);
  const h = Number(m[2]);
  if (!(w > 0 && h > 0)) {
    throw new Error(`长宽比必须为正数: "${ratioStr}"`);
  }
  return { w, h };
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      out: { type: 'string', short: 'o' },
      ratio: { type: 'string', short: 'r', default: '3:4' },
      width: { type: 'string', short: 'w', default: '1080' },
      scale: { type: 'string', short: 's', default: '2' },
      'font-size': { type: 'string', short: 'f' },
      frameless: { type: 'boolean', default: false },
      'no-header': { type: 'boolean', default: false },
      'no-footer': { type: 'boolean', default: false },
      'split-hr': { type: 'boolean', default: false },
      'split-heading': { type: 'string', default: '0' },
      title: { type: 'string' },
      prefix: { type: 'string', default: '' },
      format: { type: 'string', default: 'png' },
      quality: { type: 'string', default: '92' },
      browser: { type: 'string' },
      'debug-html': { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });

  if (values.help || positionals.length === 0) {
    console.log(HELP_TEXT.trim());
    process.exit(values.help ? 0 : 1);
  }

  const inputPath = path.resolve(positionals[0]);
  if (!existsSync(inputPath)) {
    throw new Error(`找不到 Markdown 文件: ${inputPath}`);
  }

  const ratio = parseRatio(values.ratio);
  const pixelWidth = Math.round(Number(values.width));
  const scale = Number(values.scale);
  if (!(pixelWidth >= 200)) throw new Error(`无效的 --width: ${values.width}`);
  if (!(scale >= 1 && scale <= 4)) throw new Error(`无效的 --scale (建议 1~4): ${values.scale}`);

  const logicalWidth = Math.round(pixelWidth / scale);
  const logicalHeight = Math.round((logicalWidth * ratio.h) / ratio.w);
  const actualPixelWidth = Math.round(logicalWidth * scale);
  const actualPixelHeight = Math.round(logicalHeight * scale);

  const format = values.format.toLowerCase();
  if (!['png', 'jpeg', 'webp'].includes(format)) {
    throw new Error(`不支持的图片格式 "${values.format}"，可选: png, jpeg, webp`);
  }
  const quality = Math.max(1, Math.min(100, Math.round(Number(values.quality) || 92)));
  const splitHeading = Math.max(0, Math.min(6, Math.round(Number(values['split-heading']) || 0)));

  // Auto-scale default font size comfortably for portrait vs landscape widths
  const defaultFontSize = Number(
    Math.max(14.5, Math.min(19, 16.5 * (logicalWidth / 540) ** 0.35)).toFixed(1)
  );
  const fontSize = values['font-size'] ? Number(values['font-size']) : defaultFontSize;
  if (!(fontSize >= 10 && fontSize <= 40)) {
    throw new Error(`无效的 --font-size: ${values['font-size']}`);
  }

  const mdDir = path.dirname(inputPath);
  const mdBase = path.basename(inputPath, path.extname(inputPath));
  const outDir = values.out
    ? path.resolve(values.out)
    : path.join(mdDir, `${mdBase}_cards`);

  const browserPath = findSystemBrowser(values.browser);

  // 1. Read Markdown & compile/load cached HeroUI v3 stylesheet in parallel
  const [markdownText, heroUiCssUrl] = await Promise.all([
    fs.readFile(inputPath, 'utf8'),
    ensureHeroUiStylesheet(__dirname),
  ]);

  const {
    html: renderedHtml,
    title: extractedTitle,
    titleHtml: extractedTitleHtml,
    hasMermaid,
  } = renderMarkdown(markdownText, mdDir);

  let docTitle;
  let docTitleHtml;
  if (values.title !== undefined) {
    docTitle = values.title;
    // Allow inline math / code inside custom `--title` as well
    const parsedCustom = renderMarkdown(`# ${values.title}`, mdDir);
    docTitleHtml = parsedCustom.titleHtml || escapeHtml(values.title);
  } else {
    docTitle = extractedTitle || mdBase;
    docTitleHtml = extractedTitleHtml || escapeHtml(docTitle);
  }

  const fullHtml = buildHtmlDocument({
    renderedHtml,
    docTitle,
    docTitleHtml,
    hasMermaid,
    heroUiCssUrl,
    logicalWidth,
    logicalHeight,
    fontSize,
    frameless: values.frameless,
    showHeader: !values['no-header'],
    showFooter: !values['no-footer'],
    splitHr: values['split-hr'],
    splitHeading,
    packageRoot: __dirname,
  });

  await fs.mkdir(outDir, { recursive: true });

  // Write HTML file (needed so file:// CSS, local KaTeX fonts, Mermaid bundle, and local images load reliably)
  const htmlPath = values['debug-html']
    ? path.join(outDir, '_debug.html')
    : path.join(os.tmpdir(), `md2cards_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.html`);
  await fs.writeFile(htmlPath, fullHtml, 'utf8');

  let browser;
  try {
    browser = await puppeteer.launch({
      executablePath: browserPath,
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-gpu',
        '--allow-file-access-from-files',
        '--font-render-hinting=none',
      ],
    });

    const page = await browser.newPage();
    page.on('pageerror', (err) => {
      console.error(`[Page Error] ${err.message}`);
    });
    await page.setViewport({
      width: Math.max(logicalWidth + 60, 800),
      height: Math.max(logicalHeight + 60, 800),
      deviceScaleFactor: scale,
    });

    await page.goto(pathToFileURL(htmlPath).href, {
      waitUntil: 'networkidle0',
      timeout: 30000,
    });

    // Execute Mermaid rendering + smart DOM pagination inside the live browser
    await page.evaluate(() => window.__paginateCards());
    const cardHandles = await page.$$('.card-frame');

    if (cardHandles.length === 0) {
      throw new Error('分页结果为空，未生成任何卡片。');
    }

    // Remove previous generated card images matching prefix+digits pattern so stale pages don't linger
    const prefix = values.prefix || '';
    const staleRe = new RegExp(`^${escapeRegExp(prefix)}\\d+\\.(png|jpe?g|webp)$`, 'i');
    const existing = await fs.readdir(outDir);
    for (const file of existing) {
      if (staleRe.test(file)) {
        await fs.unlink(path.join(outDir, file));
      }
    }

    const padLen = cardHandles.length >= 100 ? 3 : 2;
    const ext = format === 'jpeg' ? 'jpg' : format;
    const savedFiles = [];

    for (let i = 0; i < cardHandles.length; i++) {
      const numStr = String(i + 1).padStart(padLen, '0');
      const fileName = `${prefix}${numStr}.${ext}`;
      const filePath = path.join(outDir, fileName);

      const shotOpts = {
        path: filePath,
        type: format,
      };
      if (format === 'jpeg' || format === 'webp') {
        shotOpts.quality = quality;
      }

      await cardHandles[i].screenshot(shotOpts);
      savedFiles.push(filePath);
    }

    console.log(`✓ 生成完成！共 ${savedFiles.length} 张卡片`);
    console.log(`  源文件: ${inputPath}`);
    console.log(`  输出目录: ${outDir}`);
    console.log(
      `  规格: 比例 ${values.ratio} | 分辨率 ${actualPixelWidth}×${actualPixelHeight}px (@${scale}x) | 风格 HeroUI v3 | 字号 ${fontSize}px`
    );
    for (const f of savedFiles) {
      console.log(`  - ${path.basename(f)}`);
    }
  } finally {
    if (browser) {
      await browser.close();
    }
    if (!values['debug-html']) {
      await fs.unlink(htmlPath).catch(() => {});
    }
  }
}

main().catch((err) => {
  console.error(`✗ 出错: ${err.message}`);
  process.exit(1);
});
