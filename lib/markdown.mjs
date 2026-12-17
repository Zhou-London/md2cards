import path from 'node:path';
import { pathToFileURL } from 'node:url';
import MarkdownIt from 'markdown-it';
import katex from 'katex';
import hljs from 'highlight.js';

// Private-use Unicode sentinels to protect '|' and '\|' inside math on Markdown table lines
const SENTINEL_DBL_PIPE = '\uE090';
const SENTINEL_PIPE = '\uE091';

const BLOCK_MATH_ENVS = new Set([
  'equation',
  'equation*',
  'align',
  'align*',
  'aligned',
  'alignat',
  'alignat*',
  'alignedat',
  'gather',
  'gather*',
  'gathered',
  'multline',
  'multline*',
  'flalign',
  'flalign*',
  'split',
  'cases',
  'dcases',
  'rcases',
  'matrix',
  'pmatrix',
  'bmatrix',
  'Bmatrix',
  'vmatrix',
  'Vmatrix',
  'smallmatrix',
  'array',
  'CD',
  'subequations',
]);

const DEFAULT_KATEX_MACROS = {
  '\\R': '\\mathbb{R}',
  '\\N': '\\mathbb{N}',
  '\\Z': '\\mathbb{Z}',
  '\\Q': '\\mathbb{Q}',
  '\\C': '\\mathbb{C}',
  '\\E': '\\mathbb{E}',
  '\\Var': '\\operatorname{Var}',
  '\\Cov': '\\operatorname{Cov}',
  '\\argmax': '\\operatorname*{arg\\,max}',
  '\\argmin': '\\operatorname*{arg\\,min}',
  '\\dd': '\\mathrm{d}',
};

const ALERT_CONFIG = {
  note: {
    variant: 'accent',
    defaultTitle: 'Note',
    icon: '<svg data-slot="alert-default-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>',
  },
  tip: {
    variant: 'success',
    defaultTitle: 'Tip',
    icon: '<svg data-slot="alert-default-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/></svg>',
  },
  important: {
    variant: 'accent',
    defaultTitle: 'Important',
    icon: '<svg data-slot="alert-default-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>',
  },
  warning: {
    variant: 'warning',
    defaultTitle: 'Warning',
    icon: '<svg data-slot="alert-default-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>',
  },
  caution: {
    variant: 'danger',
    defaultTitle: 'Caution',
    icon: '<svg data-slot="alert-default-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="7.86 2 16.14 2 22 7.86 22 16.14 16.14 22 7.86 22 2 16.14 2 7.86 7.86 2"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>',
  },
};

function restoreMathSentinels(str) {
  if (!str || (str.indexOf(SENTINEL_DBL_PIPE) === -1 && str.indexOf(SENTINEL_PIPE) === -1)) {
    return str;
  }
  return str
    .replaceAll(SENTINEL_DBL_PIPE, '\\|')
    .replaceAll(SENTINEL_PIPE, '|');
}

function countPrecedingBackslashes(str, idx) {
  let count = 0;
  for (let k = idx - 1; k >= 0 && str.charCodeAt(k) === 0x5c /* \ */; k--) {
    count++;
  }
  return count;
}

/**
 * Replace `\|` and `|` inside a single math fragment so markdown-it's table cell splitter
 * never splits cells inside `$q(z|x)$` or unescapes LaTeX norm `$\|x-y\|_2$`.
 */
function maskPipesInMathSegment(segment) {
  let out = '';
  for (let i = 0; i < segment.length; i++) {
    const ch = segment[i];
    if (ch === '\\' && i + 1 < segment.length) {
      const next = segment[i + 1];
      if (next === '|') {
        out += SENTINEL_DBL_PIPE;
        i++;
        continue;
      }
      out += ch + next;
      i++;
      continue;
    }
    if (ch === '|') {
      out += SENTINEL_PIPE;
      continue;
    }
    out += ch;
  }
  return out;
}

/**
 * Protect pipes inside inline math spans on potential Markdown table rows,
 * skipping fenced code blocks and inline code backtick spans.
 */
function protectTableMathPipes(markdown) {
  const lines = markdown.split('\n');
  let activeFenceChar = null;
  let activeFenceLen = 0;

  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];
    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
    if (fenceMatch) {
      const seq = fenceMatch[1];
      const ch = seq[0];
      if (!activeFenceChar) {
        activeFenceChar = ch;
        activeFenceLen = seq.length;
        continue;
      } else if (ch === activeFenceChar && seq.length >= activeFenceLen && /^\s*[`~]+\s*$/.test(line)) {
        activeFenceChar = null;
        activeFenceLen = 0;
        continue;
      }
    }

    if (activeFenceChar || line.indexOf('|') === -1) continue;

    let res = '';
    let i = 0;
    const len = line.length;

    while (i < len) {
      const code = line.charCodeAt(i);

      // Skip inline backtick code spans (`...` or ``...``)
      if (code === 0x60 /* ` */) {
        let tickEnd = i + 1;
        while (tickEnd < len && line.charCodeAt(tickEnd) === 0x60) tickEnd++;
        const tickCount = tickEnd - i;
        const ticks = '`'.repeat(tickCount);
        let search = tickEnd;
        let closedAt = -1;
        while (search < len) {
          const idx = line.indexOf(ticks, search);
          if (idx === -1) break;
          const beforeOk = idx === 0 || line.charCodeAt(idx - 1) !== 0x60;
          const afterOk = idx + tickCount >= len || line.charCodeAt(idx + tickCount) !== 0x60;
          if (beforeOk && afterOk) {
            closedAt = idx + tickCount;
            break;
          }
          search = idx + 1;
        }
        if (closedAt !== -1) {
          res += line.slice(i, closedAt);
          i = closedAt;
          continue;
        }
        res += ticks;
        i = tickEnd;
        continue;
      }

      // Handle \( ... \) or \[ ... \] on the table line
      if (code === 0x5c /* \ */ && i + 1 < len) {
        const next = line.charCodeAt(i + 1);
        if (next === 0x28 /* ( */ || next === 0x5b /* [ */) {
          const closeChar = next === 0x28 ? ')' : ']';
          let closeIdx = -1;
          for (let k = i + 2; k < len; k++) {
            if (line[k] === closeChar && countPrecedingBackslashes(line, k) % 2 === 1) {
              closeIdx = k;
              break;
            }
          }
          if (closeIdx !== -1) {
            const openDelim = line.slice(i, i + 2);
            const inner = line.slice(i + 2, closeIdx - 1);
            res += openDelim + maskPipesInMathSegment(inner) + '\\' + closeChar;
            i = closeIdx + 1;
            continue;
          }
        }
        // Escaped character (e.g. \$ or \| outside math)
        res += line.slice(i, i + 2);
        i += 2;
        continue;
      }

      // Handle $$ ... $$ or $ ... $ on the table line
      if (code === 0x24 /* $ */) {
        if (i + 1 < len && line.charCodeAt(i + 1) === 0x24) {
          let closeIdx = -1;
          for (let k = i + 2; k < len - 1; k++) {
            if (
              line.charCodeAt(k) === 0x24 &&
              line.charCodeAt(k + 1) === 0x24 &&
              countPrecedingBackslashes(line, k) % 2 === 0
            ) {
              closeIdx = k;
              break;
            }
          }
          if (closeIdx !== -1) {
            const inner = line.slice(i + 2, closeIdx);
            res += '$$' + maskPipesInMathSegment(inner) + '$$';
            i = closeIdx + 2;
            continue;
          }
        } else if (i + 1 < len && !/\s/.test(line[i + 1])) {
          let closeIdx = -1;
          let k = i + 1;
          while (k < len) {
            if (line.charCodeAt(k) === 0x5c) {
              k += 2;
              continue;
            }
            if (line.charCodeAt(k) === 0x24) {
              const prevNotSpace = k > i + 1 && !/\s/.test(line[k - 1]);
              const nextNotDollar = k + 1 >= len || line.charCodeAt(k + 1) !== 0x24;
              const nextNotDigit = k + 1 >= len || !/[0-9]/.test(line[k + 1]);
              if (prevNotSpace && nextNotDollar && nextNotDigit) {
                closeIdx = k;
                break;
              }
            }
            k++;
          }
          if (closeIdx !== -1) {
            const inner = line.slice(i + 1, closeIdx);
            res += '$' + maskPipesInMathSegment(inner) + '$';
            i = closeIdx + 1;
            continue;
          }
        }
      }

      res += line[i];
      i++;
    }

    lines[li] = res;
  }

  return lines.join('\n');
}

/**
 * Normalize LaTeX environments that KaTeX expects under slightly different names.
 */
function normalizeTexForKatex(rawTex, displayMode) {
  let tex = restoreMathSentinels(rawTex).trim();

  // Alias multline / flalign to KaTeX-supported gathered / align
  tex = tex
    .replace(/\\begin\{multline\*?\}/g, '\\begin{gathered}')
    .replace(/\\end\{multline\*?\}/g, '\\end{gathered}')
    .replace(/\\begin\{flalign(\*?)\}/g, '\\begin{align$1}')
    .replace(/\\end\{flalign(\*?)\}/g, '\\end{align$1}');

  // Standalone \begin{split}...\end{split} without outer equation/align needs aligned in KaTeX
  if (displayMode && /^\\begin\{split\}([\s\S]*)\\end\{split\}$/.test(tex)) {
    tex = tex.replace(/^\\begin\{split\}([\s\S]*)\\end\{split\}$/, '\\begin{aligned}$1\\end{aligned}');
  }

  return tex;
}

/**
 * Render LaTeX expression safely with KaTeX.
 */
function renderKatex(rawTex, displayMode, macros) {
  const tex = normalizeTexForKatex(rawTex, displayMode);
  try {
    const html = katex.renderToString(tex, {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: true,
      macros,
    });
    const hasTag = html.includes('<span class="tag">');
    return { html, hasTag };
  } catch {
    const escaped = escapeHtml(tex);
    return {
      html: displayMode
        ? `<pre class="math-error">${escaped}</pre>`
        : `<code class="math-error">${escaped}</code>`,
      hasTag: false,
    };
  }
}

function findUnescapedDoubleDollar(str, fromIndex = 0) {
  let idx = fromIndex;
  while (idx < str.length - 1) {
    const found = str.indexOf('$$', idx);
    if (found === -1) return -1;
    if (countPrecedingBackslashes(str, found) % 2 === 0) {
      return found;
    }
    idx = found + 2;
  }
  return -1;
}

function findUnescapedBracketClose(str, closeChar, fromIndex = 0) {
  for (let k = fromIndex; k < str.length; k++) {
    if (str[k] === closeChar && countPrecedingBackslashes(str, k) % 2 === 1) {
      return k - 1; // index of the '\' in '\]' or '\)'
    }
  }
  return -1;
}

/**
 * CJK-friendly & LaTeX-environment-aware KaTeX plugin for markdown-it.
 * Supports:
 *   - Block display math: $$...$$, \[...\], and bare \begin{env}...\end{env}
 *   - Inline math: $...$, \(...\), inline $$...$$, and inline \[...\]
 */
function mathPlugin(md, docMacros) {
  function mathBlock(state, startLine, endLine, silent) {
    const pos = state.bMarks[startLine] + state.tShift[startLine];
    const max = state.eMarks[startLine];
    // Respect indented code blocks (4+ spaces beyond block indent)
    if (state.sCount[startLine] - state.blkIndent >= 4) return false;

    const lineText = state.src.slice(pos, max);
    const trimmed = lineText.trim();

    // 1. Bare \begin{env} ... \end{env} block
    if (trimmed.startsWith('\\begin{')) {
      const envMatch = trimmed.match(/^\\begin\{([a-zA-Z]+\*?)\}/);
      if (envMatch && BLOCK_MATH_ENVS.has(envMatch[1])) {
        const rootEnv = envMatch[1];
        const openRe = new RegExp(`\\\\begin\\{${rootEnv.replace('*', '\\*')}\\}`, 'g');
        const closeRe = new RegExp(`\\\\end\\{${rootEnv.replace('*', '\\*')}\\}`, 'g');

        let depth = 0;
        let nextLine = startLine;
        let found = false;
        const lines = [];

        for (; nextLine < endLine; nextLine++) {
          const lPos = state.bMarks[nextLine] + Math.min(state.tShift[nextLine], state.blkIndent);
          const lMax = state.eMarks[nextLine];
          const lText = state.src.slice(Math.max(state.bMarks[nextLine], lPos), lMax);

          const opens = (lText.match(openRe) || []).length;
          const closes = (lText.match(closeRe) || []).length;
          depth += opens - closes;
          lines.push(lText);

          if (depth <= 0 && closes > 0) {
            const endTag = `\\end{${rootEnv}}`;
            const endTagIdx = lText.lastIndexOf(endTag);
            const trailing = lText.slice(endTagIdx + endTag.length).trim();
            if (trailing.length > 0) {
              // Trailing inline text after \end{env}: let paragraph parser handle
              return false;
            }
            found = true;
            nextLine++;
            break;
          }
        }

        if (!found) return false;
        if (silent) return true;

        state.line = nextLine;
        const token = state.push('math_block', 'div', 0);
        token.block = true;
        token.content = lines.join('\n').trim();
        token.map = [startLine, state.line];
        return true;
      }
    }

    // 2. $$ ... $$ or \[ ... \] block
    let mode = null;
    let firstLineRest = '';
    if (trimmed.startsWith('$$')) {
      mode = 'dollar';
      const leadIdx = lineText.indexOf('$$');
      firstLineRest = lineText.slice(leadIdx + 2);
    } else if (trimmed.startsWith('\\[')) {
      mode = 'bracket';
      const leadIdx = lineText.indexOf('\\[');
      firstLineRest = lineText.slice(leadIdx + 2);
    } else {
      return false;
    }

    // Check if closed on the very first line
    const firstCloseIdx =
      mode === 'dollar'
        ? findUnescapedDoubleDollar(firstLineRest, 0)
        : findUnescapedBracketClose(firstLineRest, ']', 0);

    if (firstCloseIdx !== -1) {
      const inner = firstLineRest.slice(0, firstCloseIdx);
      const afterClose = firstLineRest.slice(firstCloseIdx + 2).trim();
      // If there is trailing text or another formula on the same line (e.g. "$$a=1$$ 文字 $$b=2$$"),
      // fall back to paragraph + inline math so nothing gets swallowed or misparsed!
      if (afterClose.length > 0 || !inner.trim()) {
        return false;
      }
      if (silent) return true;
      state.line = startLine + 1;
      const token = state.push('math_block', 'div', 0);
      token.block = true;
      token.content = inner.trim();
      token.map = [startLine, state.line];
      return true;
    }

    // Multi-line $$ ... $$ or \[ ... \]
    let found = false;
    let nextLine = startLine + 1;
    const lines = [];
    if (firstLineRest.trim().length > 0) {
      lines.push(firstLineRest);
    }

    for (; nextLine < endLine; nextLine++) {
      // Negative tShift occurs inside blockquotes/lists when a blank line has fewer spaces; clamp safely
      const shift = state.tShift[nextLine] < 0 ? 0 : state.tShift[nextLine];
      const lPos = state.bMarks[nextLine] + shift;
      const lMax = state.eMarks[nextLine];
      const lText = state.src.slice(lPos, lMax);

      const closeIdx =
        mode === 'dollar'
          ? findUnescapedDoubleDollar(lText, 0)
          : findUnescapedBracketClose(lText, ']', 0);

      if (closeIdx !== -1) {
        const trailing = lText.slice(closeIdx + 2).trim();
        if (trailing.length > 0) {
          return false;
        }
        const before = lText.slice(0, closeIdx);
        if (before.trim().length > 0) lines.push(before);
        found = true;
        nextLine++;
        break;
      }
      lines.push(lText);
    }

    if (!found) return false;
    if (silent) return true;

    state.line = nextLine;
    const token = state.push('math_block', 'div', 0);
    token.block = true;
    token.content = lines.join('\n').trim();
    token.map = [startLine, state.line];
    return true;
  }

  function mathInline(state, silent) {
    const src = state.src;
    const pos = state.pos;
    const max = state.posMax;

    // 1. \( ... \) or \[ ... \] — runs BEFORE markdown-it's `escape` rule so `\(` isn't stripped to `(`
    if (src.charCodeAt(pos) === 0x5c /* \ */ && pos + 1 < max) {
      const nextCh = src.charCodeAt(pos + 1);
      if (nextCh === 0x28 /* ( */ || nextCh === 0x5b /* [ */) {
        const isDisplay = nextCh === 0x5b;
        const closeChar = isDisplay ? ']' : ')';
        let closeSlashIdx = -1;

        for (let k = pos + 2; k < max; k++) {
          if (src.charCodeAt(k) === 0x0a && k + 1 < max && src.charCodeAt(k + 1) === 0x0a) {
            return false;
          }
          if (src[k] === closeChar && countPrecedingBackslashes(src, k) % 2 === 1) {
            closeSlashIdx = k - 1;
            break;
          }
        }

        if (closeSlashIdx === -1) return false;
        const expr = src.slice(pos + 2, closeSlashIdx);
        if (!expr.trim()) return false;

        if (!silent) {
          const token = state.push(isDisplay ? 'math_inline_display' : 'math_inline', 'span', 0);
          token.content = expr.trim();
        }
        state.pos = closeSlashIdx + 2;
        return true;
      }
      return false;
    }

    // 2. $...$ or inline $$...$$
    if (src.charCodeAt(pos) !== 0x24 /* $ */) return false;

    // Inline $$...$$
    if (pos + 1 < max && src.charCodeAt(pos + 1) === 0x24) {
      let search = pos + 2;
      while (search < max - 1) {
        const idx = src.indexOf('$$', search);
        if (idx === -1 || idx >= max - 1) return false;
        if (src.slice(pos + 2, idx).includes('\n\n')) return false;
        if (countPrecedingBackslashes(src, idx) % 2 === 0) {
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

    // Single $...$: opening $ must not be followed by whitespace
    if (pos + 1 >= max) return false;
    if (/\s/.test(src[pos + 1])) return false;

    let matchPos = pos + 1;
    while (matchPos < max) {
      const ch = src.charCodeAt(matchPos);
      if (ch === 0x5c /* \ */) {
        matchPos += 2;
        continue;
      }
      if (ch === 0x0a /* \n */) {
        if (matchPos + 1 < max && src.charCodeAt(matchPos + 1) === 0x0a) return false;
      }
      if (ch === 0x24 /* $ */) {
        const prevNotSpace = matchPos > pos + 1 && !/\s/.test(src[matchPos - 1]);
        const nextNotDollar = !(matchPos + 1 < max && src.charCodeAt(matchPos + 1) === 0x24);
        // Guard against currency ranges like "$50/$100" or "$10-$20"
        const nextNotDigit = !(matchPos + 1 < max && /[0-9]/.test(src[matchPos + 1]));
        if (prevNotSpace && nextNotDollar && nextNotDigit) {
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
  // CRITICAL: Register BEFORE 'escape' so `\(` and `\[` are not stripped into `(` and `[`
  md.inline.ruler.before('escape', 'math_inline', mathInline);

  md.renderer.rules.math_block = (tokens, idx) => {
    const { html, hasTag } = renderKatex(tokens[idx].content, true, docMacros);
    const tagClass = hasTag ? ' has-tag' : '';
    return `<div class="math-block surface surface--secondary${tagClass}">${html}</div>\n`;
  };

  md.renderer.rules.math_inline = (tokens, idx) => {
    const { html } = renderKatex(tokens[idx].content, false, docMacros);
    return `<span class="math-inline">${html}</span>`;
  };

  // Use <span> (styled as block) instead of <div> inside <p> so HTML5 parser never auto-splits <p>!
  md.renderer.rules.math_inline_display = (tokens, idx) => {
    const { html, hasTag } = renderKatex(tokens[idx].content, true, docMacros);
    const tagClass = hasTag ? ' has-tag' : '';
    return `<span class="math-inline-display surface surface--secondary${tagClass}">${html}</span>`;
  };
}

/**
 * Transform GitHub-style callout blockquotes (`> [!NOTE]`, `> [!TIP]`, `> [!IMPORTANT]`,
 * `> [!WARNING]`, `> [!CAUTION]`) into HeroUI v3 Alert components.
 */
function githubAlertPlugin(md) {
  md.core.ruler.after('inline', 'heroui_alerts', (state) => {
    const tokens = state.tokens;
    for (let i = 0; i < tokens.length; i++) {
      if (tokens[i].type !== 'blockquote_open') continue;

      // Find matching blockquote_close at same nesting level
      let depth = 1;
      let closeIdx = -1;
      for (let j = i + 1; j < tokens.length; j++) {
        if (tokens[j].type === 'blockquote_open') depth++;
        else if (tokens[j].type === 'blockquote_close') {
          depth--;
          if (depth === 0) {
            closeIdx = j;
            break;
          }
        }
      }
      if (closeIdx === -1) continue;

      // First child inside blockquote must be paragraph_open -> inline
      if (
        i + 2 >= closeIdx ||
        tokens[i + 1].type !== 'paragraph_open' ||
        tokens[i + 2].type !== 'inline'
      ) {
        continue;
      }

      const inlineTok = tokens[i + 2];
      const match = inlineTok.content.match(
        /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:[ \t]+([^\n]+))?(?:\n([\s\S]*))?$/i
      );
      if (!match) continue;

      const alertKey = match[1].toLowerCase();
      const cfg = ALERT_CONFIG[alertKey] || ALERT_CONFIG.note;
      const customTitle = (match[2] || '').trim();
      const remainingText = match[3] !== undefined ? match[3] : '';

      // Render custom title inline markdown (e.g. math or code in alert title) if provided
      let titleHtml = escapeHtml(cfg.defaultTitle);
      if (customTitle) {
        const titleChildren = [];
        state.md.inline.parse(customTitle, state.md, state.env, titleChildren);
        titleHtml = state.md.renderer.render(titleChildren, state.md.options, state.env);
      }

      tokens[i].type = 'heroui_alert_open';
      tokens[i].tag = 'div';
      tokens[i].meta = { alertKey, variant: cfg.variant, titleHtml, icon: cfg.icon };

      tokens[closeIdx].type = 'heroui_alert_close';
      tokens[closeIdx].tag = 'div';

      if (remainingText.trim().length > 0) {
        inlineTok.content = remainingText;
        const newChildren = [];
        state.md.inline.parse(remainingText, state.md, state.env, newChildren);
        inlineTok.children = newChildren;
      } else {
        // Remove empty first paragraph (`paragraph_open`, `inline`, `paragraph_close`)
        tokens.splice(i + 1, 3);
      }
    }
  });

  md.renderer.rules.heroui_alert_open = (tokens, idx) => {
    const { alertKey, variant, titleHtml, icon } = tokens[idx].meta;
    return (
      `<div class="alert alert--${variant} md-alert" data-alert-type="${alertKey}">` +
      `<div class="alert__indicator">${icon}</div>` +
      `<div class="alert__content">` +
      `<div class="alert__title">${titleHtml}</div>` +
      `<div class="alert__description">`
    );
  };

  md.renderer.rules.heroui_alert_close = () => `</div></div></div>\n`;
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

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Parse a Markdown file's content into rendered HTML (with HeroUI v3 component classes),
 * extract its plain/rich document title, and report whether Mermaid blocks are present.
 */
export function renderMarkdown(markdownText, baseDir) {
  const normalized = protectTableMathPipes(
    markdownText
      .replace(/\r\n/g, '\n')
      .replace(/^\s*<!--\s*pagebreak\s*-->\s*$/gim, '\n<div class="manual-pagebreak"></div>\n')
  );

  const docMacros = { ...DEFAULT_KATEX_MACROS };
  let hasMermaid = false;

  const md = new MarkdownIt({
    html: true,
    linkify: true,
    typographer: false,
    breaks: false,
  });

  md.use(mathPlugin, docMacros);
  md.use(githubAlertPlugin);

  // Horizontal rule -> HeroUI v3 Separator
  md.renderer.rules.hr = () =>
    '<hr class="separator separator--horizontal separator--default md-hr" />\n';

  // Links -> HeroUI v3 Link style
  const defaultLinkOpen =
    md.renderer.rules.link_open ||
    ((tokens, idx, options, env, self) => self.renderToken(tokens, idx, options));
  md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
    tokens[idx].attrJoin('class', 'link md-link');
    return defaultLinkOpen(tokens, idx, options, env, self);
  };

  // Fenced code blocks -> Mermaid diagram card OR HeroUI v3 Surface + Chip code card
  md.renderer.rules.fence = (tokens, idx) => {
    const token = tokens[idx];
    const langInfo = (token.info || '').trim().split(/\s+/)[0] || '';
    const lang = langInfo.toLowerCase();
    const code = restoreMathSentinels(token.content.replace(/\n+$/, ''));

    if (lang === 'mermaid') {
      hasMermaid = true;
      return (
        `<div class="mermaid-card surface surface--secondary" data-mermaid="true">` +
        `<pre class="mermaid-source">${escapeHtml(code)}</pre>` +
        `<div class="mermaid-diagram"></div>` +
        `</div>\n`
      );
    }

    let highlighted;
    const displayLang = langInfo;
    if (lang && hljs.getLanguage(lang)) {
      highlighted = hljs.highlight(code, { language: lang, ignoreIllegals: true }).value;
    } else {
      highlighted = escapeHtml(code);
    }

    const linesHtml = splitHighlightedLines(highlighted);
    const chipHtml = displayLang
      ? `<div class="code-chips"><span class="chip chip--sm chip--default chip--soft code-lang-chip"><span class="chip__label code-lang">${escapeHtml(displayLang)}</span></span></div>`
      : `<div class="code-chips"></div>`;

    const headerHtml =
      `<div class="code-header">` +
      `<span class="code-dots"><i></i><i></i><i></i></span>` +
      chipHtml +
      `</div>`;

    return (
      `<div class="code-card surface surface--secondary" data-lang="${escapeHtml(displayLang)}">` +
      headerHtml +
      `<pre class="hljs"><code>${linesHtml}</code></pre>` +
      `</div>\n`
    );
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

  // Tables -> HeroUI v3 Table component structure (.table-root.table-root--primary)
  const defaultTokenRender = (tokens, idx, options, env, self) =>
    self.renderToken(tokens, idx, options);

  md.renderer.rules.table_open = () =>
    '<div class="table-root table-root--primary table-wrap md-table-root"><div class="table__scroll-container"><table class="table__content">';
  md.renderer.rules.table_close = () => '</table></div></div>\n';
  md.renderer.rules.thead_open = () => '<thead class="table__header">';
  md.renderer.rules.tbody_open = () => '<tbody class="table__body">';
  md.renderer.rules.tr_open = (tokens, idx, options, env, self) => {
    tokens[idx].attrJoin('class', 'table__row');
    return (md.renderer.rules.tr_open_orig || defaultTokenRender)(tokens, idx, options, env, self);
  };
  md.renderer.rules.th_open = (tokens, idx, options, env, self) => {
    tokens[idx].attrJoin('class', 'table__column');
    return defaultTokenRender(tokens, idx, options, env, self);
  };
  md.renderer.rules.td_open = (tokens, idx, options, env, self) => {
    tokens[idx].attrJoin('class', 'table__cell');
    return defaultTokenRender(tokens, idx, options, env, self);
  };

  const tokens = md.parse(normalized, {});
  let title = '';
  let titleHtml = '';

  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].type === 'heading_open' && tokens[i].tag === 'h1') {
      const inlineToken = tokens[i + 1];
      if (inlineToken && inlineToken.type === 'inline') {
        const rawInline = restoreMathSentinels(inlineToken.content);
        title = rawInline
          .replace(/[*_`~]/g, '')
          .replace(/\$\$([^$]+)\$\$/g, '$1')
          .replace(/\$([^$]+)\$/g, '$1')
          .replace(/\\\(([\s\S]*?)\\\)/g, '$1')
          .replace(/\\\[([\s\S]*?)\\\]/g, '$1')
          .trim();

        if (inlineToken.children && inlineToken.children.length > 0) {
          titleHtml = restoreMathSentinels(
            md.renderer.renderInline(inlineToken.children, md.options, {})
          ).replace(/<\/?a\b[^>]*>/gi, '');
        }
        break;
      }
    }
  }

  const html = restoreMathSentinels(md.renderer.render(tokens, md.options, {}));
  return { html, title, titleHtml, hasMermaid };
}
