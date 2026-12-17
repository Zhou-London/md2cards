import path from 'node:path';
import { pathToFileURL } from 'node:url';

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
  docTitleHtml,
  hasMermaid,
  heroUiCssUrl,
  logicalWidth,
  logicalHeight,
  fontSize,
  frameless,
  showHeader,
  showFooter,
  splitHr,
  splitHeading,
  packageRoot,
}) {
  const katexCssUrl = pathToFileURL(
    path.join(packageRoot, 'node_modules', 'katex', 'dist', 'katex.min.css')
  ).href;
  const hljsCssUrl = pathToFileURL(
    path.join(packageRoot, 'node_modules', 'highlight.js', 'styles', 'github.min.css')
  ).href;
  const mermaidJsUrl = pathToFileURL(
    path.join(packageRoot, 'node_modules', 'mermaid', 'dist', 'mermaid.min.js')
  ).href;
  const paginateJsUrl = pathToFileURL(
    path.join(packageRoot, 'lib', 'paginate.js')
  ).href;

  const framePadding = frameless ? 0 : Math.round(Math.max(12, Math.min(22, logicalWidth * 0.028)));
  const cardRadius = frameless ? '0px' : 'min(32px, var(--radius-3xl))';
  const innerPadX = Math.round(Math.max(24, Math.min(44, logicalWidth * 0.062)));
  const innerPadTop = Math.round(Math.max(20, Math.min(34, logicalHeight * 0.036)));
  const innerPadBottom = Math.round(Math.max(16, Math.min(26, logicalHeight * 0.026)));

  const paginationConfig = JSON.stringify({
    docTitle,
    docTitleHtml: docTitleHtml || escapeHtml(docTitle),
    showHeader,
    showFooter,
    splitHr,
    splitHeading,
  });

  const mermaidScriptTag = hasMermaid ? `<script src="${mermaidJsUrl}"></script>\n` : '';

  return `<!DOCTYPE html>
<html lang="zh-CN" class="light" data-theme="light">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(docTitle || 'Markdown Cards')}</title>
<link rel="stylesheet" href="${heroUiCssUrl}" />
<link rel="stylesheet" href="${katexCssUrl}" />
<link rel="stylesheet" href="${hljsCssUrl}" />
<style>
/* Pure HeroUI v3 Default Theme — only card layout dimensions & font stacks declared here */
:root {
  --card-w: ${logicalWidth}px;
  --card-h: ${logicalHeight}px;
  --frame-pad: ${framePadding}px;
  --card-radius: ${cardRadius};
  --pad-x: ${innerPadX}px;
  --pad-top: ${innerPadTop}px;
  --pad-bottom: ${innerPadBottom}px;
  --base-font: ${fontSize}px;
  --font-sans: 'Inter', 'Noto Sans SC', 'PingFang SC', 'Microsoft YaHei', 'Segoe UI', system-ui, -apple-system, sans-serif;
  --font-mono: 'JetBrains Mono', 'Cascadia Code', 'Google Sans Code', 'Consolas', 'Noto Sans SC', monospace;
}

html, body {
  margin: 0;
  padding: 0;
  background: var(--background);
  font-family: var(--font-sans);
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

/* ==================== HeroUI v3 Card Shell ==================== */
.card-frame {
  width: var(--card-w);
  height: var(--card-h);
  padding: var(--frame-pad);
  background: var(--background);
  flex: 0 0 auto;
  overflow: hidden;
  position: relative;
}

/* Native HeroUI .card.card--default constrained to fixed reading-card ratio */
.card.card-paper {
  width: 100%;
  height: 100%;
  padding: 0;
  gap: 0;
  border-radius: var(--card-radius);
  box-shadow: ${frameless ? 'none' : 'var(--surface-shadow)'};
  overflow: hidden;
  position: relative;
}

.card__header.card-header {
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  gap: 0;
  padding: 14px var(--pad-x) 0 var(--pad-x);
}

.card__header.card-header.hidden {
  display: none;
}

.card-header-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-bottom: 10px;
}

.card-header-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11.5px;
  font-weight: 500;
  color: var(--muted);
  letter-spacing: 0.01em;
}

.card-header-dot {
  width: 6px;
  height: 6px;
  border-radius: 9999px;
  background: var(--accent);
  box-shadow: 0 0 0 3px var(--accent-soft);
  flex: 0 0 auto;
}

.card-header-title-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.card-header-title-text .katex {
  font-size: 0.98em;
}

.card__content.card-body {
  flex: 1 1 auto;
  min-height: 0;
  display: block;
  overflow: hidden;
  padding: var(--pad-top) var(--pad-x) 10px var(--pad-x);
  font-family: var(--font-sans);
  font-size: var(--base-font);
  line-height: 1.76;
  color: var(--foreground);
  word-break: break-word;
  overflow-wrap: break-word;
}

.card-paper.has-header .card__content.card-body {
  padding-top: 16px;
}

.card-body > :first-child {
  margin-top: 0 !important;
}

.card-body > :last-child {
  margin-bottom: 0 !important;
}

.card__footer.card-footer {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 8px var(--pad-x) var(--pad-bottom) var(--pad-x);
}

.card__footer.card-footer.hidden {
  display: none;
}

.card-footer .footer-progress {
  max-width: 148px;
  flex: 1 1 auto;
}

.card-footer .progress-bar__track {
  height: 4px;
  border-radius: 9999px;
}

.card-footer .progress-bar__fill {
  border-radius: 9999px;
  transition: none;
}

.card-footer .page-chip {
  font-variant-numeric: tabular-nums;
  font-size: 11px;
  line-height: 1.45;
  padding: 2px 8px;
  letter-spacing: 0.03em;
}

/* ==================== HeroUI v3 Prose & Typography ==================== */
.md-content h1,
.md-content h2,
.md-content h3,
.md-content h4,
.md-content h5,
.md-content h6 {
  color: var(--foreground);
  font-weight: 600;
  line-height: 1.36;
  letter-spacing: -0.02em;
}

.md-content h1 {
  font-size: 1.48em;
  font-weight: 700;
  line-height: 1.34;
  margin: 0 0 0.76em 0;
  padding-bottom: 0.5em;
  border-bottom: 1px solid var(--separator);
}

.md-content h2 {
  font-size: 1.22em;
  font-weight: 650;
  margin: 0.96em 0 0.5em 0;
  padding-left: 0.6em;
  position: relative;
}

.md-content h2::before {
  content: '';
  position: absolute;
  left: 0;
  top: 0.18em;
  bottom: 0.18em;
  width: 3px;
  border-radius: 9999px;
  background: var(--accent);
}

.md-content h3 {
  font-size: 1.11em;
  font-weight: 600;
  margin: 0.88em 0 0.44em 0;
  padding-left: 0.54em;
  position: relative;
}

.md-content h3::before {
  content: '';
  position: absolute;
  left: 0;
  top: 0.24em;
  bottom: 0.24em;
  width: 2.5px;
  border-radius: 9999px;
  background: color-mix(in oklab, var(--accent) 65%, transparent);
}

.md-content h4 {
  font-size: 1.02em;
  margin: 0.8em 0 0.36em 0;
  color: var(--accent-soft-foreground);
}

.md-content p {
  margin: 0 0 0.68em 0;
  text-align: left;
  line-break: strict;
}

.md-content strong {
  color: var(--foreground);
  font-weight: 650;
}

.md-content em {
  font-style: italic;
}

.md-content a.md-link {
  display: inline;
  color: var(--accent-soft-foreground);
  text-decoration: underline;
  text-decoration-color: var(--accent-soft);
  text-underline-offset: 3px;
}

.md-content hr.md-hr {
  margin: 0.92em 0;
  border: none;
}

/* Lists */
.md-content ul {
  list-style-type: disc;
  margin: 0 0 0.68em 0;
  padding-left: 1.38em;
}

.md-content ol {
  list-style-type: decimal;
  margin: 0 0 0.68em 0;
  padding-left: 1.42em;
}

.md-content ul ul {
  list-style-type: circle;
}

.md-content ul ul,
.md-content ol ul,
.md-content ul ol,
.md-content ol ol {
  margin: 0.28em 0 0.24em 0;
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
  margin: 0 0 0.34em 0;
}

.md-content li > p:last-child {
  margin-bottom: 0;
}

.md-content ul > li::marker {
  color: var(--accent);
}

.md-content ol > li::marker {
  color: var(--accent);
  font-weight: 600;
}

/* Inline Code — native HeroUI .typography-prose code tokens */
.md-content :not(pre) > code {
  font-family: var(--font-mono);
  font-size: 0.85em;
  background: var(--default);
  color: var(--default-foreground);
  border-radius: calc(var(--radius) * 0.75);
  padding: 0.12em 0.38em;
  margin: 0 0.08em;
  vertical-align: 0.02em;
  word-break: break-word;
}

/* ==================== HeroUI Surface Code Cards ==================== */
.md-content .code-card {
  margin: 0.58em 0 0.74em 0;
  border-radius: calc(var(--radius) * 1.5);
  border: 1px solid var(--border);
  overflow: hidden;
}

.md-content .code-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 28px;
  padding: 4px 10px 4px 12px;
  background: var(--surface-tertiary);
  border-bottom: 1px solid var(--separator);
}

.md-content .code-dots {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.md-content .code-dots i {
  display: inline-block;
  width: 7px;
  height: 7px;
  border-radius: 9999px;
  background: color-mix(in oklab, var(--muted) 42%, transparent);
}

.md-content .code-chips {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.md-content .code-lang-chip {
  height: 18px;
  padding: 0 6px;
  border-radius: 9999px;
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.md-content .code-card pre.hljs {
  margin: 0;
  padding: 10px 13px;
  background: transparent;
  font-family: var(--font-mono);
  font-size: 0.78em;
  line-height: 1.56;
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
  min-height: 1.56em;
}

.md-content .code-line-empty {
  min-height: 0;
  height: 0.65em;
}

/* ==================== KaTeX Math Rendering Fixes ==================== */
/* CRITICAL: Protect KaTeX fraction lines, \boxed, \overline, and array borders
   from Tailwind v4 / HeroUI global border-color: var(--border) reset! */
.katex,
.katex *,
.katex ::before,
.katex ::after {
  border-color: currentColor;
}

/* Display Math — native HeroUI Surface Secondary */
.md-content .math-block,
.md-content .math-inline-display {
  display: block;
  width: 100%;
  margin: 0.58em 0 0.74em 0;
  padding: 11px 14px;
  border-radius: calc(var(--radius) * 1.5);
  border: 1px solid var(--border);
  text-align: center;
  overflow: hidden;
  position: relative;
}

.md-content .math-block .katex-display,
.md-content .math-inline-display .katex-display {
  margin: 0 !important;
  width: 100%;
}

.md-content .math-block .katex,
.md-content .math-inline-display .katex {
  font-size: 1.05em;
}

/* Inline Math: display: inline preserves KaTeX native line breaks at +, -, =, , */
.md-content .math-inline {
  display: inline;
  padding-inline: 0.08em;
}

.md-content .math-inline .katex {
  font-size: 1.02em;
}

.md-content .math-error {
  color: var(--danger);
  font-family: var(--font-mono);
  font-size: 0.85em;
}

/* ==================== HeroUI v3 Alerts (> [!NOTE] etc.) ==================== */
.md-content .alert.md-alert {
  margin: 0.6em 0 0.76em 0;
  padding: 11px 14px;
  gap: 10px;
  border-radius: calc(var(--radius) * 1.75);
  box-shadow: none;
  border: 1px solid var(--border);
  background: var(--surface-secondary);
}

.md-content .alert.md-alert.alert--accent {
  background: var(--accent-soft);
  border-color: color-mix(in oklab, var(--accent) 22%, transparent);
}

.md-content .alert.md-alert.alert--success {
  background: var(--success-soft);
  border-color: color-mix(in oklab, var(--success) 26%, transparent);
}

.md-content .alert.md-alert.alert--warning {
  background: var(--warning-soft);
  border-color: color-mix(in oklab, var(--warning) 28%, transparent);
}

.md-content .alert.md-alert.alert--danger {
  background: var(--danger-soft);
  border-color: color-mix(in oklab, var(--danger) 24%, transparent);
}

.md-content .alert.md-alert .alert__indicator {
  padding: 2px 0 0 0;
  flex: 0 0 auto;
}

.md-content .alert.md-alert .alert__content {
  min-width: 0;
  gap: 2px;
}

.md-content .alert.md-alert .alert__title {
  font-size: 0.92em;
  line-height: 1.4;
  font-weight: 600;
}

.md-content .alert.md-alert .alert__description {
  width: 100%;
  font-size: 0.93em;
  line-height: 1.66;
  color: var(--foreground);
}

.md-content .alert.md-alert .alert__description > :last-child {
  margin-bottom: 0;
}

/* Standard Blockquote — native HeroUI surface & accent tokens */
.md-content blockquote {
  margin: 0.58em 0 0.74em 0;
  padding: 10px 14px;
  background: var(--surface-secondary);
  border: 1px solid var(--border);
  border-left: 3px solid var(--accent);
  border-radius: calc(var(--radius) * 0.75) calc(var(--radius) * 1.5) calc(var(--radius) * 1.5) calc(var(--radius) * 0.75);
  color: var(--muted);
  font-size: 0.94em;
  line-height: 1.68;
}

.md-content blockquote p {
  margin: 0 0 0.4em 0;
}

.md-content blockquote p:last-child {
  margin-bottom: 0;
}

/* ==================== HeroUI v3 Tables ==================== */
.md-content .md-table-root.table-root--primary {
  margin: 0.6em 0 0.76em 0;
  padding: 3px;
  border-radius: calc(var(--radius) * 1.75);
  border: 1px solid var(--border);
  background: var(--surface-secondary);
}

.md-content .md-table-root .table__scroll-container {
  overflow: hidden;
}

.md-content .md-table-root .table__content {
  font-size: 0.86em;
  line-height: 1.5;
}

.md-content .md-table-root .table__column {
  padding: 7px 11px;
  font-size: 0.92em;
  font-weight: 600;
  color: var(--foreground);
}

.md-content .md-table-root .table__cell {
  padding: 7px 11px;
  font-size: 0.96em;
  line-height: 1.52;
}

.md-content .md-table-root .table__body tr:first-child td:first-child {
  border-start-start-radius: calc(var(--radius) * 1.25);
}
.md-content .md-table-root .table__body tr:first-child td:last-child {
  border-start-end-radius: calc(var(--radius) * 1.25);
}
.md-content .md-table-root .table__body tr:last-child td:first-child {
  border-end-start-radius: calc(var(--radius) * 1.25);
}
.md-content .md-table-root .table__body tr:last-child td:last-child {
  border-end-end-radius: calc(var(--radius) * 1.25);
}

/* ==================== Mermaid Diagram Card ==================== */
.md-content .mermaid-card {
  margin: 0.6em 0 0.76em 0;
  padding: 12px 14px;
  border-radius: calc(var(--radius) * 1.5);
  border: 1px solid var(--border);
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
}

.md-content .mermaid-source {
  display: none;
}

.md-content .mermaid-diagram {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.md-content .mermaid-diagram svg {
  max-width: 100%;
  height: auto;
  display: block;
}

/* Images */
.md-content img {
  display: block;
  max-width: 100%;
  height: auto;
  margin: 0.55em auto;
  border-radius: calc(var(--radius) * 1.5);
  border: 1px solid var(--border);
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
${mermaidScriptTag}<script src="${paginateJsUrl}"></script>
</body>
</html>`;
}
