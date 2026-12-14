import path from 'node:path';
import { pathToFileURL } from 'node:url';
import MarkdownIt from 'markdown-it';
import katex from 'katex';
import hljs from 'highlight.js';

/**
 * Render LaTeX expression safely with KaTeX.
 */
function renderKatex(tex, displayMode) {
  try {
    return katex.renderToString(tex.trim(), {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: true,
    });
  } catch (err) {
    const escaped = tex
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    return displayMode
      ? `<pre class="math-error">${escaped}</pre>`
      : `<code class="math-error">${escaped}</code>`;
  }
}

/**
 * CJK-friendly KaTeX plugin for markdown-it.
 * Supports:
 *   - Block display math: $$...$$ and \[...\]
 *   - Inline math: $...$ and \(...\) (works adjacent to Chinese chars/punctuation)
 */
function mathPlugin(md) {
  // Block rule: $$...$$ or \[...\]
  function mathBlock(state, startLine, endLine, silent) {
    let pos = state.bMarks[startLine] + state.tShift[startLine];
    let max = state.eMarks[startLine];
    const lineText = state.src.slice(pos, max);

    let openDelim = null;
    let closeDelim = null;
    if (lineText.startsWith('$$')) {
      openDelim = '$$';
      closeDelim = '$$';
    } else if (lineText.startsWith('\\[')) {
      openDelim = '\\[';
      closeDelim = '\\]';
    } else {
      return false;
    }

    if (silent) return true;

    const firstLineRest = lineText.slice(openDelim.length);
    let nextLine = startLine;
    let content = '';

    // Single-line display math: $$ ... $$
    if (firstLineRest.trimEnd().endsWith(closeDelim) && firstLineRest.trim().length > closeDelim.length) {
      const idx = firstLineRest.lastIndexOf(closeDelim);
      content = firstLineRest.slice(0, idx);
      nextLine = startLine + 1;
    } else if (
      openDelim === '$$' &&
      firstLineRest.trim().length > 0 &&
      firstLineRest.includes('$$')
    ) {
      const idx = firstLineRest.indexOf('$$');
      content = firstLineRest.slice(0, idx);
      nextLine = startLine + 1;
    } else {
      // Multi-line display math
      let found = false;
      const lines = [];
      if (firstLineRest.trim().length > 0) {
        lines.push(firstLineRest);
      }
      for (nextLine = startLine + 1; nextLine < endLine; nextLine++) {
        const lPos = state.bMarks[nextLine] + state.tShift[nextLine];
        const lMax = state.eMarks[nextLine];
        const lText = state.src.slice(lPos, lMax);
        const closeIdx = lText.indexOf(closeDelim);
        if (closeIdx !== -1) {
          const before = lText.slice(0, closeIdx);
          if (before.trim().length > 0) lines.push(before);
          found = true;
          nextLine++;
          break;
        }
        lines.push(lText);
      }
      if (!found) return false;
      content = lines.join('\n');
    }

    state.line = nextLine;
    const token = state.push('math_block', 'div', 0);
    token.block = true;
    token.content = content.trim();
    token.map = [startLine, state.line];
    return true;
  }

  // Inline rule: $$...$$, $...$, \(...\), \[...\]
  function mathInline(state, silent) {
    const src = state.src;
    const pos = state.pos;
    const max = state.posMax;

    // Handle \( ... \) or \[ ... \]
    if (src.charCodeAt(pos) === 0x5c /* \ */ && pos + 1 < max) {
      const nextCh = src.charCodeAt(pos + 1);
      if (nextCh === 0x28 /* ( */ || nextCh === 0x5b /* [ */) {
        const isDisplay = nextCh === 0x5b;
        const closeSeq = isDisplay ? '\\]' : '\\)';
        const endIdx = src.indexOf(closeSeq, pos + 2);
        if (endIdx === -1) return false;
        const expr = src.slice(pos + 2, endIdx);
        if (!expr.trim()) return false;
        if (!silent) {
          const token = state.push(isDisplay ? 'math_inline_display' : 'math_inline', 'span', 0);
          token.content = expr.trim();
        }
        state.pos = endIdx + 2;
        return true;
      }
      return false;
    }

    // Handle $...$ or inline $$...$$
    if (src.charCodeAt(pos) !== 0x24 /* $ */) return false;

    // Inline $$...$$
    if (pos + 1 < max && src.charCodeAt(pos + 1) === 0x24) {
      let search = pos + 2;
      while (search < max) {
        const idx = src.indexOf('$$', search);
        if (idx === -1) return false;
        // Ensure not escaped
        let bs = 0;
        for (let k = idx - 1; k >= pos + 2 && src.charCodeAt(k) === 0x5c; k--) bs++;
        if (bs % 2 === 0) {
          const expr = src.slice(pos + 2, idx);
          if (!expr.trim()) return false;
          if (!silent) {
            const token = state.push('math_inline_display', 'span', 0);
            token.content = expr.trim();
          }
          state.pos = idx + 2;
          return true;
        }
        search = idx + 2;
      }
      return false;
    }

    // Single $...$: opening $ cannot be followed by whitespace or newline
    if (pos + 1 >= max) return false;
    const afterOpen = src[pos + 1];
    if (/\s/.test(afterOpen)) return false;

    let matchPos = pos + 1;
    while (matchPos < max) {
      const ch = src.charCodeAt(matchPos);
      if (ch === 0x5c /* \ */) {
        matchPos += 2;
        continue;
      }
      if (ch === 0x0a /* \n */) {
        // Don't span across blank lines
        if (matchPos + 1 < max && src.charCodeAt(matchPos + 1) === 0x0a) return false;
      }
      if (ch === 0x24 /* $ */) {
        // Closing $ cannot be preceded by whitespace
        if (matchPos > pos + 1 && !/\s/.test(src[matchPos - 1])) {
          // Make sure it isn't part of $$
          if (matchPos + 1 < max && src.charCodeAt(matchPos + 1) === 0x24) {
            return false;
          }
          const expr = src.slice(pos + 1, matchPos);
          if (!silent) {
            const token = state.push('math_inline', 'span', 0);
            token.content = expr;
          }
          state.pos = matchPos + 1;
          return true;
        }
      }
      matchPos++;
    }
    return false;
  }

  md.block.ruler.after('blockquote', 'math_block', mathBlock, {
    alt: ['paragraph', 'reference', 'blockquote', 'list'],
  });
  md.inline.ruler.after('backticks', 'math_inline', mathInline);

  md.renderer.rules.math_block = (tokens, idx) => {
    const html = renderKatex(tokens[idx].content, true);
    return `<div class="math-block">${html}</div>\n`;
  };

  md.renderer.rules.math_inline = (tokens, idx) => {
    const html = renderKatex(tokens[idx].content, false);
    return `<span class="math-inline">${html}</span>`;
  };

  md.renderer.rules.math_inline_display = (tokens, idx) => {
    const html = renderKatex(tokens[idx].content, true);
    return `<div class="math-block">${html}</div>`;
  };
}

/**
 * Split highlighted HTML cleanly into per-line spans while keeping open tags balanced,
 * enabling clean pagination across pages if a code block is very tall.
 */
function splitHighlightedLines(html) {
  const rawLines = html.split('\n');
  const openTagStack = [];
  const result = [];

  for (const rawLine of rawLines) {
    const prefix = openTagStack.join('');
    // Scan tags in this line to update stack for next line
    const tagRegex = /<\/?span\b[^>]*>/g;
    let m;
    while ((m = tagRegex.exec(rawLine)) !== null) {
      if (m[0].startsWith('</')) {
        openTagStack.pop();
      } else {
        openTagStack.push(m[0]);
      }
    }
    const suffix = '</span>'.repeat(openTagStack.length);
    const content = prefix + rawLine + suffix;
    if (rawLine.trim() === '') {
      result.push('<span class="code-line code-line-empty"></span>');
    } else {
      result.push(`<span class="code-line">${content}</span>`);
    }
  }

  return result.join('');
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Parse a Markdown file's content into rendered HTML and extract its document title.
 */
export function renderMarkdown(markdownText, baseDir) {
  // Normalize line endings and convert explicit pagebreak HTML comments into marker divs
  const normalized = markdownText
    .replace(/\r\n/g, '\n')
    .replace(/^\s*<!--\s*pagebreak\s*-->\s*$/gim, '\n<div class="manual-pagebreak"></div>\n');

  const md = new MarkdownIt({
    html: true,
    linkify: true,
    typographer: false,
    breaks: false,
  });

  md.use(mathPlugin);

  // Custom fenced code block renderer with language badge and per-line spans
  md.renderer.rules.fence = (tokens, idx) => {
    const token = tokens[idx];
    const langInfo = (token.info || '').trim().split(/\s+/)[0] || '';
    const lang = langInfo.toLowerCase();
    // Strip trailing blank lines inside code blocks for cleaner card padding
    const code = token.content.replace(/\n+$/, '');

    let highlighted;
    let displayLang = langInfo;
    if (lang && hljs.getLanguage(lang)) {
      highlighted = hljs.highlight(code, { language: lang, ignoreIllegals: true }).value;
    } else {
      highlighted = escapeHtml(code);
    }

    const linesHtml = splitHighlightedLines(highlighted);
    const badge = displayLang
      ? `<div class="code-header"><span class="code-dots"><i></i><i></i><i></i></span><span class="code-lang">${escapeHtml(displayLang)}</span></div>`
      : `<div class="code-header code-header-minimal"><span class="code-dots"><i></i><i></i><i></i></span></div>`;

    return `<div class="code-card" data-lang="${escapeHtml(displayLang)}">${badge}<pre class="hljs"><code>${linesHtml}</code></pre></div>\n`;
  };

  // Resolve relative image paths against baseDir
  const defaultImageRender =
    md.renderer.rules.image ||
    ((tokens, idx, options, env, self) => self.renderToken(tokens, idx, options));

  md.renderer.rules.image = (tokens, idx, options, env, self) => {
    const token = tokens[idx];
    const srcIdx = token.attrIndex('src');
    if (srcIdx >= 0 && baseDir) {
      const src = token.attrs[srcIdx][1];
      if (src && !/^(https?:|data:|file:)/i.test(src)) {
        const absPath = path.resolve(baseDir, decodeURIComponent(src));
        token.attrs[srcIdx][1] = pathToFileURL(absPath).href;
      }
    }
    return defaultImageRender(tokens, idx, options, env, self);
  };

  // Wrap tables so wide tables can be cleanly scaled
  const defaultTableOpen =
    md.renderer.rules.table_open ||
    ((tokens, idx, options, env, self) => self.renderToken(tokens, idx, options));
  const defaultTableClose =
    md.renderer.rules.table_close ||
    ((tokens, idx, options, env, self) => self.renderToken(tokens, idx, options));

  md.renderer.rules.table_open = (tokens, idx, options, env, self) =>
    `<div class="table-wrap">${defaultTableOpen(tokens, idx, options, env, self)}`;
  md.renderer.rules.table_close = (tokens, idx, options, env, self) =>
    `${defaultTableClose(tokens, idx, options, env, self)}</div>`;

  // Extract first H1 text as document title (plain text, stripping inline markdown)
  const tokens = md.parse(normalized, {});
  let title = '';
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].type === 'heading_open' && tokens[i].tag === 'h1') {
      const inlineToken = tokens[i + 1];
      if (inlineToken && inlineToken.type === 'inline') {
        title = inlineToken.content
          .replace(/[*_`~]/g, '')
          .replace(/\$([^$]+)\$/g, '$1')
          .trim();
        break;
      }
    }
  }

  const html = md.renderer.render(tokens, md.options, {});
  return { html, title };
}
