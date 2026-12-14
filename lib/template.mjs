import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const THEMES = {
  paper: {
    name: 'paper',
    hljsStyle: 'github.min.css',
    vars: {
      '--frame-bg': '#EAE5DC',
      '--card-bg': '#FFFDF9',
      '--card-border': 'rgba(120, 102, 82, 0.16)',
      '--card-shadow': '0 10px 30px rgba(45, 35, 22, 0.08), 0 2px 6px rgba(45, 35, 22, 0.04)',
      '--ink': '#232629',
      '--ink-strong': '#111315',
      '--ink-muted': '#6F6A62',
      '--ink-subtle': '#9A9389',
      '--accent': '#B85636',
      '--accent-soft': 'rgba(184, 86, 54, 0.10)',
      '--accent-border': 'rgba(184, 86, 54, 0.28)',
      '--divider': 'rgba(120, 102, 82, 0.16)',
      '--inline-code-bg': '#F3ECE2',
      '--inline-code-ink': '#9A3F24',
      '--inline-code-border': 'rgba(184, 86, 54, 0.16)',
      '--code-bg': '#F7F4EE',
      '--code-header-bg': '#EFEAE0',
      '--code-border': 'rgba(120, 102, 82, 0.18)',
      '--math-bg': '#F8F4EC',
      '--math-border': 'rgba(184, 86, 54, 0.22)',
      '--quote-bg': '#FAF6EE',
      '--quote-border': '#C46849',
      '--quote-ink': '#46413A',
      '--table-head-bg': '#F3EEE5',
      '--table-stripe-bg': 'rgba(243, 238, 229, 0.45)',
      '--progress-track': 'rgba(120, 102, 82, 0.15)',
      '--progress-fill': '#B85636',
    },
  },
  clean: {
    name: 'clean',
    hljsStyle: 'github.min.css',
    vars: {
      '--frame-bg': '#EBF0F5',
      '--card-bg': '#FFFFFF',
      '--card-border': 'rgba(15, 23, 42, 0.08)',
      '--card-shadow': '0 10px 30px rgba(15, 23, 42, 0.07), 0 2px 6px rgba(15, 23, 42, 0.04)',
      '--ink': '#1F2937',
      '--ink-strong': '#0F172A',
      '--ink-muted': '#64748B',
      '--ink-subtle': '#94A3B8',
      '--accent': '#2563EB',
      '--accent-soft': 'rgba(37, 99, 235, 0.08)',
      '--accent-border': 'rgba(37, 99, 235, 0.24)',
      '--divider': 'rgba(15, 23, 42, 0.09)',
      '--inline-code-bg': '#F1F5F9',
      '--inline-code-ink': '#1D4ED8',
      '--inline-code-border': 'rgba(37, 99, 235, 0.14)',
      '--code-bg': '#F8FAFC',
      '--code-header-bg': '#F1F5F9',
      '--code-border': 'rgba(15, 23, 42, 0.10)',
      '--math-bg': '#F8FAFC',
      '--math-border': 'rgba(37, 99, 235, 0.20)',
      '--quote-bg': '#F8FAFC',
      '--quote-border': '#3B82F6',
      '--quote-ink': '#334155',
      '--table-head-bg': '#F1F5F9',
      '--table-stripe-bg': 'rgba(241, 245, 249, 0.5)',
      '--progress-track': 'rgba(15, 23, 42, 0.10)',
      '--progress-fill': '#2563EB',
    },
  },
  dark: {
    name: 'dark',
    hljsStyle: 'github-dark.min.css',
    vars: {
      '--frame-bg': '#0D1117',
      '--card-bg': '#161B22',
      '--card-border': 'rgba(240, 246, 252, 0.10)',
      '--card-shadow': '0 12px 32px rgba(0, 0, 0, 0.45)',
      '--ink': '#D5DCE4',
      '--ink-strong': '#F0F6FC',
      '--ink-muted': '#8B949E',
      '--ink-subtle': '#6E7681',
      '--accent': '#E39B62',
      '--accent-soft': 'rgba(227, 155, 98, 0.12)',
      '--accent-border': 'rgba(227, 155, 98, 0.30)',
      '--divider': 'rgba(240, 246, 252, 0.10)',
      '--inline-code-bg': 'rgba(110, 118, 129, 0.22)',
      '--inline-code-ink': '#F2B27A',
      '--inline-code-border': 'rgba(240, 246, 252, 0.10)',
      '--code-bg': '#0F141B',
      '--code-header-bg': '#1C222B',
      '--code-border': 'rgba(240, 246, 252, 0.10)',
      '--math-bg': '#1B222C',
      '--math-border': 'rgba(227, 155, 98, 0.28)',
      '--quote-bg': '#1B222C',
      '--quote-border': '#E39B62',
      '--quote-ink': '#B8C2CC',
      '--table-head-bg': '#1F2733',
      '--table-stripe-bg': 'rgba(255, 255, 255, 0.03)',
      '--progress-track': 'rgba(240, 246, 252, 0.12)',
      '--progress-fill': '#E39B62',
    },
  },
};

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildHtmlDocument({
  renderedHtml,
  docTitle,
  logicalWidth,
  logicalHeight,
  fontSize,
  themeName,
  frameless,
  showHeader,
  showFooter,
  splitHr,
  splitHeading,
  packageRoot,
}) {
  const theme = THEMES[themeName] || THEMES.paper;
  const katexCssUrl = pathToFileURL(
    path.join(packageRoot, 'node_modules', 'katex', 'dist', 'katex.min.css')
  ).href;
  const hljsCssUrl = pathToFileURL(
    path.join(packageRoot, 'node_modules', 'highlight.js', 'styles', theme.hljsStyle)
  ).href;
  const paginateJsUrl = pathToFileURL(
    path.join(packageRoot, 'lib', 'paginate.js')
  ).href;

  const themeVarsCss = Object.entries(theme.vars)
    .map(([k, v]) => `  ${k}: ${v};`)
    .join('\n');

  const framePadding = frameless ? 0 : Math.round(Math.max(12, Math.min(22, logicalWidth * 0.028)));
  const cardRadius = frameless ? 0 : 14;
  const innerPadX = Math.round(Math.max(24, Math.min(44, logicalWidth * 0.062)));
  const innerPadTop = Math.round(Math.max(20, Math.min(34, logicalHeight * 0.036)));
  const innerPadBottom = Math.round(Math.max(16, Math.min(28, logicalHeight * 0.028)));

  const paginationConfig = JSON.stringify({
    docTitle,
    showHeader,
    showFooter,
    splitHr,
    splitHeading,
  });

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(docTitle || 'Markdown Cards')}</title>
<link rel="stylesheet" href="${katexCssUrl}" />
<link rel="stylesheet" href="${hljsCssUrl}" />
<style>
:root {
${themeVarsCss}
  --card-w: ${logicalWidth}px;
  --card-h: ${logicalHeight}px;
  --frame-pad: ${framePadding}px;
  --card-radius: ${cardRadius}px;
  --pad-x: ${innerPadX}px;
  --pad-top: ${innerPadTop}px;
  --pad-bottom: ${innerPadBottom}px;
  --base-font: ${fontSize}px;
  --font-sans: 'Noto Sans SC', 'Microsoft YaHei', 'PingFang SC', 'Segoe UI', system-ui, -apple-system, sans-serif;
  --font-serif: 'Noto Serif SC', 'Noto Sans SC', 'Songti SC', serif;
  --font-mono: 'Cascadia Code', 'Google Sans Code', 'JetBrains Mono', 'Consolas', 'Noto Sans SC', monospace;
}

* {
  box-sizing: border-box;
}

html, body {
  margin: 0;
  padding: 0;
  background: #222;
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
}

#deck {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 24px;
  padding: 0;
}

/* Fixed aspect-ratio outer frame (screenshot target) */
.card-frame {
  width: var(--card-w);
  height: var(--card-h);
  padding: var(--frame-pad);
  background: var(--frame-bg);
  flex: 0 0 auto;
  overflow: hidden;
  position: relative;
}

.card-paper {
  width: 100%;
  height: 100%;
  background: var(--card-bg);
  border-radius: var(--card-radius);
  border: ${frameless ? 'none' : '1px solid var(--card-border)'};
  box-shadow: ${frameless ? 'none' : 'var(--card-shadow)'};
  display: flex;
  flex-direction: column;
  overflow: hidden;
  position: relative;
}

/* Subtle accent bar on top of first page */
.card-paper.is-first::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 4px;
  background: var(--accent);
}

.card-header {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 15px var(--pad-x) 10px var(--pad-x);
  border-bottom: 1px solid var(--divider);
  font-family: var(--font-sans);
  font-size: 11.5px;
  font-weight: 500;
  color: var(--ink-muted);
  letter-spacing: 0.01em;
}

.card-header.hidden {
  display: none;
}

.card-header-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  display: flex;
  align-items: center;
  gap: 7px;
}

.card-header-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--accent);
  flex: 0 0 auto;
}

.card-header-page {
  flex: 0 0 auto;
  font-variant-numeric: tabular-nums;
  color: var(--ink-subtle);
}

.card-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
  padding: var(--pad-top) var(--pad-x) 10px var(--pad-x);
  font-family: var(--font-sans);
  font-size: var(--base-font);
  line-height: 1.72;
  color: var(--ink);
  word-break: break-word;
  overflow-wrap: break-word;
}

.card-paper.has-header .card-body {
  padding-top: 16px;
}

.card-body > :first-child {
  margin-top: 0 !important;
}

.card-body > :last-child {
  margin-bottom: 0 !important;
}

.card-footer {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 10px var(--pad-x) var(--pad-bottom) var(--pad-x);
  font-family: var(--font-sans);
  font-size: 11.5px;
  color: var(--ink-subtle);
}

.card-footer.hidden {
  display: none;
}

.progress-track {
  flex: 1 1 auto;
  max-width: 140px;
  height: 3px;
  border-radius: 99px;
  background: var(--progress-track);
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  border-radius: 99px;
  background: var(--progress-fill);
}

.page-counter {
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: var(--ink-muted);
}

/* ==================== Typography ==================== */
.md-content h1,
.md-content h2,
.md-content h3,
.md-content h4,
.md-content h5,
.md-content h6 {
  color: var(--ink-strong);
  font-weight: 700;
  line-height: 1.35;
  letter-spacing: -0.01em;
}

.md-content h1 {
  font-family: var(--font-serif);
  font-size: 1.48em;
  line-height: 1.34;
  font-feature-settings: "palt" 1;
  margin: 0 0 0.72em 0;
  padding-bottom: 0.48em;
  border-bottom: 1.5px solid var(--divider);
}

.md-content h2 {
  font-size: 1.24em;
  margin: 0.95em 0 0.5em 0;
  padding-left: 0.55em;
  border-left: 3.5px solid var(--accent);
}

.md-content h3 {
  font-size: 1.12em;
  margin: 0.9em 0 0.45em 0;
  padding-left: 0.52em;
  border-left: 3px solid var(--accent);
}

.md-content h4 {
  font-size: 1.02em;
  margin: 0.8em 0 0.35em 0;
  color: var(--accent);
}

.md-content p {
  margin: 0 0 0.68em 0;
  text-align: left;
  line-break: strict;
}

.md-content strong {
  color: var(--ink-strong);
  font-weight: 700;
}

.md-content em {
  font-style: italic;
}

.md-content a {
  color: var(--accent);
  text-decoration: none;
  border-bottom: 1px solid var(--accent-border);
}

.md-content hr {
  border: none;
  height: 1px;
  background: var(--divider);
  margin: 0.9em 0;
}

/* Lists */
.md-content ul,
.md-content ol {
  margin: 0 0 0.68em 0;
  padding-left: 1.38em;
}

.md-content ul ul,
.md-content ol ul,
.md-content ul ol,
.md-content ol ol {
  margin: 0.3em 0 0.25em 0;
}

.md-content li {
  margin: 0 0 0.36em 0;
  text-align: left;
  line-break: strict;
}

.md-content li:last-child {
  margin-bottom: 0;
}

.md-content li > p {
  margin: 0 0 0.35em 0;
}

.md-content li > p:last-child {
  margin-bottom: 0;
}

.md-content ul > li::marker {
  color: var(--accent);
}

.md-content ol > li::marker {
  color: var(--accent);
  font-weight: 700;
}

/* Inline code */
.md-content :not(pre) > code {
  font-family: var(--font-mono);
  font-size: 0.86em;
  background: var(--inline-code-bg);
  color: var(--inline-code-ink);
  border: 1px solid var(--inline-code-border);
  border-radius: 4px;
  padding: 0.08em 0.34em;
  margin: 0 0.08em;
  vertical-align: 0.02em;
  word-break: break-word;
}

/* Code blocks */
.md-content .code-card {
  margin: 0.55em 0 0.72em 0;
  border-radius: 9px;
  border: 1px solid var(--code-border);
  background: var(--code-bg);
  overflow: hidden;
}

.md-content .code-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 5px 11px;
  background: var(--code-header-bg);
  border-bottom: 1px solid var(--code-border);
}

.md-content .code-header-minimal {
  padding: 5px 11px;
}

.md-content .code-dots {
  display: inline-flex;
  gap: 5px;
}

.md-content .code-dots i {
  display: inline-block;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--ink-subtle);
  opacity: 0.4;
}

.md-content .code-lang {
  font-family: var(--font-mono);
  font-size: 10.5px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--ink-muted);
}

.md-content .code-card pre.hljs {
  margin: 0;
  padding: 10px 12px;
  background: transparent;
  font-family: var(--font-mono);
  font-size: 0.78em;
  line-height: 1.54;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  word-break: break-word;
  overflow-x: hidden;
}

.md-content .code-card pre.hljs code {
  font-family: inherit;
  background: transparent;
  border: none;
  padding: 0;
  margin: 0;
  color: inherit;
  display: block;
}

.md-content .code-line {
  display: block;
  min-height: 1.54em;
}

.md-content .code-line-empty {
  min-height: 0;
  height: 0.65em;
}

/* Display Math */
.md-content .math-block {
  margin: 0.55em 0 0.72em 0;
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--math-bg);
  border: 1px solid var(--math-border);
  text-align: center;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
}

.md-content .math-block .katex-display {
  margin: 0 !important;
  max-width: 100%;
}

.md-content .math-block .katex {
  font-size: 1.06em;
}

/* Inline Math */
.md-content .math-inline {
  display: inline-block;
  vertical-align: baseline;
  max-width: 100%;
}

.md-content .math-inline .katex {
  font-size: 1.02em;
}

/* Blockquote */
.md-content blockquote {
  margin: 0.55em 0 0.72em 0;
  padding: 10px 14px;
  background: var(--quote-bg);
  border-left: 3.5px solid var(--quote-border);
  border-radius: 0 8px 8px 0;
  color: var(--quote-ink);
  font-size: 0.94em;
  line-height: 1.66;
}

.md-content blockquote p {
  margin: 0 0 0.4em 0;
}

.md-content blockquote p:last-child {
  margin-bottom: 0;
}

/* Tables */
.md-content .table-wrap {
  margin: 0.55em 0 0.72em 0;
  overflow: hidden;
}

.md-content table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.88em;
  line-height: 1.5;
}

.md-content th,
.md-content td {
  border: 1px solid var(--divider);
  padding: 6px 9px;
  text-align: left;
}

.md-content th {
  background: var(--table-head-bg);
  color: var(--ink-strong);
  font-weight: 700;
}

.md-content tbody tr:nth-child(even) td {
  background: var(--table-stripe-bg);
}

/* Images */
.md-content img {
  display: block;
  max-width: 100%;
  height: auto;
  margin: 0.5em auto;
  border-radius: 8px;
}

.manual-pagebreak {
  display: none;
}

/* Hidden staging area for exact-width pre-measurement */
#staging-host {
  position: fixed;
  top: 0;
  left: -99999px;
  visibility: hidden;
  pointer-events: none;
}
</style>
</head>
<body>
<div id="staging-host">
  <div id="staging" class="md-content">
${renderedHtml}
  </div>
</div>
<div id="deck"></div>

<script>
window.__CONFIG__ = ${paginationConfig};
</script>
<script src="${paginateJsUrl}"></script>
</body>
</html>`;
}
