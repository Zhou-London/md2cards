window.__paginateCards = async function paginateCards() {
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  const cfg = window.__CONFIG__;
  const deck = document.getElementById('deck');
  const staging = document.getElementById('staging');

  const HEADING_RE = /^H[1-6]$/;
  const isHeading = (el) => el && HEADING_RE.test(el.tagName);
  const headingLevel = (el) => (isHeading(el) ? parseInt(el.tagName[1], 10) : 99);
  const isDivider = (el) => el && el.tagName === 'HR';
  const isManualBreak = (el) => el && el.classList && el.classList.contains('manual-pagebreak');
  const isLeadInTarget = (el) =>
    el &&
    (el.classList.contains('math-block') ||
      el.classList.contains('code-card') ||
      el.classList.contains('mermaid-card') ||
      el.classList.contains('md-alert') ||
      el.classList.contains('table-wrap') ||
      el.tagName === 'UL' ||
      el.tagName === 'OL' ||
      el.tagName === 'BLOCKQUOTE');

  function isShortLeadInText(text, heightPx) {
    const trimmed = (text || '').trim();
    return heightPx <= 140 && /[:：]$/.test(trimmed);
  }

  function createCard(isFirst, startsWithH1) {
    const frame = document.createElement('div');
    frame.className = 'card-frame';

    const hideHeaderOnThisPage = !cfg.showHeader || (isFirst && startsWithH1) || !cfg.docTitle;

    const paper = document.createElement('div');
    paper.className =
      'card card--default card-paper' +
      (isFirst ? ' is-first' : '') +
      (hideHeaderOnThisPage ? '' : ' has-header');

    const header = document.createElement('div');
    header.className = 'card__header card-header' + (hideHeaderOnThisPage ? ' hidden' : '');
    header.innerHTML =
      '<div class="card-header-row">' +
      '<div class="card-header-title"><span class="card-header-dot"></span><span class="card-header-title-text"></span></div>' +
      '<span class="chip chip--sm chip--default chip--soft card-header-page-chip' +
      (cfg.showFooter ? ' hidden' : '') +
      '"><span class="chip__label card-header-page"></span></span>' +
      '</div>' +
      '<div class="separator separator--horizontal separator--default"></div>';

    const titleSpan = header.querySelector('.card-header-title-text');
    if (cfg.docTitleHtml) {
      titleSpan.innerHTML = cfg.docTitleHtml;
    } else {
      titleSpan.textContent = cfg.docTitle || '';
    }

    const body = document.createElement('div');
    body.className = 'card__content card-body md-content';

    const footer = document.createElement('div');
    footer.className = 'card__footer card-footer' + (cfg.showFooter ? '' : ' hidden');
    footer.innerHTML =
      '<div class="progress-bar progress-bar--sm progress-bar--accent footer-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">' +
      '<div class="progress-bar__track"><div class="progress-bar__fill"></div></div>' +
      '</div>' +
      '<span class="chip chip--sm chip--default chip--soft page-chip"><span class="chip__label page-counter"></span></span>';

    paper.appendChild(header);
    paper.appendChild(body);
    paper.appendChild(footer);
    frame.appendChild(paper);
    deck.appendChild(frame);

    return { frame, paper, header, body, footer };
  }

  // Probe exact body inner width & height
  const firstRawChild = staging.firstElementChild;
  const startsWithH1 = !!(firstRawChild && firstRawChild.tagName === 'H1');
  const probeCard = createCard(false, false);
  const bodyStyle = getComputedStyle(probeCard.body);
  const baseFontPx = parseFloat(bodyStyle.fontSize) || 16;
  const contentWidth =
    probeCard.body.clientWidth -
    parseFloat(bodyStyle.paddingLeft) -
    parseFloat(bodyStyle.paddingRight);
  const normalBodyHeight =
    probeCard.body.clientHeight -
    parseFloat(bodyStyle.paddingTop) -
    parseFloat(bodyStyle.paddingBottom);
  probeCard.frame.remove();

  // Set staging width to exact content width for accurate measurement & auto-scaling
  staging.style.width = contentWidth + 'px';
  staging.style.fontFamily = bodyStyle.fontFamily;
  staging.style.fontSize = bodyStyle.fontSize;
  staging.style.lineHeight = bodyStyle.lineHeight;

  // Render Mermaid diagrams locally into HeroUI-styled vector SVGs before measurement
  const mermaidCards = Array.from(staging.querySelectorAll('.mermaid-card'));
  if (mermaidCards.length > 0 && window.mermaid) {
    window.mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'loose',
      theme: 'base',
      fontFamily: bodyStyle.fontFamily,
      flowchart: {
        useMaxWidth: true,
        htmlLabels: true,
        curve: 'basis',
        padding: 12,
      },
      sequence: {
        useMaxWidth: true,
      },
      themeVariables: {
        background: 'transparent',
        primaryColor: '#EFF6FF',
        primaryTextColor: '#18181B',
        primaryBorderColor: '#60A5FA',
        lineColor: '#71717A',
        secondaryColor: '#F4F4F5',
        secondaryTextColor: '#18181B',
        tertiaryColor: '#FAFAFA',
        tertiaryTextColor: '#18181B',
        mainBkg: '#EFF6FF',
        nodeBorder: '#60A5FA',
        clusterBkg: '#FAFAFA',
        clusterBorder: '#E4E4E7',
        edgeLabelBackground: '#FFFFFF',
      },
    });

    for (let idx = 0; idx < mermaidCards.length; idx++) {
      const cardEl = mermaidCards[idx];
      const srcEl = cardEl.querySelector('.mermaid-source');
      const targetEl = cardEl.querySelector('.mermaid-diagram');
      const code = srcEl ? srcEl.textContent.trim() : '';
      if (!code || !targetEl) continue;

      try {
        const { svg } = await window.mermaid.render('md2cards_mmd_' + idx, code);
        targetEl.innerHTML = svg;
        const svgEl = targetEl.querySelector('svg');
        if (svgEl) {
          svgEl.style.maxWidth = '100%';
          svgEl.style.height = 'auto';
          svgEl.style.maxHeight = Math.floor(normalBodyHeight * 0.68) + 'px';
        }
      } catch (err) {
        // Graceful fallback: expose source code rather than failing card render
        if (srcEl) {
          srcEl.style.display = 'block';
          srcEl.style.margin = '0';
          srcEl.style.fontSize = '0.78em';
          srcEl.style.whiteSpace = 'pre-wrap';
        }
        targetEl.remove();
      }
    }
  }

  // Wait for any images inside staging to load
  const imgs = Array.from(document.querySelectorAll('#staging img'));
  await Promise.all(
    imgs.map((img) =>
      img.complete
        ? Promise.resolve()
        : new Promise((res) => {
            img.onload = res;
            img.onerror = res;
          })
    )
  );

  // Constrain images to max card content height
  for (const img of staging.querySelectorAll('img')) {
    img.style.maxHeight = Math.floor(normalBodyHeight * 0.72) + 'px';
    img.style.objectFit = 'contain';
  }

  /**
   * Compute required horizontal width of a display KaTeX element, accounting for
   * right-aligned `\tag{...}` equation numbers so centered equations never collide with tags.
   */
  function measureDisplayKatexRequiredWidth(block, katexEl) {
    const tagEl = block.querySelector('.katex-html > .tag');
    if (!tagEl) {
      return katexEl.scrollWidth;
    }
    const bases = Array.from(block.querySelectorAll('.katex-html > .base'));
    let eqW = 0;
    if (bases.length > 0) {
      let minLeft = Infinity;
      let maxRight = -Infinity;
      for (const b of bases) {
        const r = b.getBoundingClientRect();
        if (r.width > 0) {
          if (r.left < minLeft) minLeft = r.left;
          if (r.right > maxRight) maxRight = r.right;
        }
      }
      if (maxRight > minLeft) eqW = maxRight - minLeft;
    }
    const tagW = tagEl.getBoundingClientRect().width;
    // Centered equation + right-aligned tag needs symmetric clearance on both sides
    return Math.max(eqW + 2 * tagW + 24, eqW + tagW + 16);
  }

  // Auto-scale wide display math blocks cleanly without dead vertical whitespace
  for (const block of staging.querySelectorAll('.math-block, .math-inline-display')) {
    const displayEl = block.querySelector('.katex-display');
    const katexEl = block.querySelector('.katex-display > .katex') || block.querySelector('.katex');
    if (!katexEl) continue;

    const bStyle = getComputedStyle(block);
    const padX = (parseFloat(bStyle.paddingLeft) || 0) + (parseFloat(bStyle.paddingRight) || 0);
    const availW = block.clientWidth - padX - 4;
    if (availW <= 0) continue;

    const reqW = measureDisplayKatexRequiredWidth(block, katexEl);
    if (reqW > availW) {
      const curPx = parseFloat(getComputedStyle(katexEl).fontSize) || baseFontPx * 1.05;
      const minPx = Math.max(8.5, baseFontPx * 0.5);
      const targetPx = Math.max(minPx, curPx * (availW / reqW) * 0.97);
      katexEl.style.fontSize = targetPx.toFixed(2) + 'px';

      // Re-measure after native font-size reflow; only fall back to exact-box scale for extreme width
      const newReqW = measureDisplayKatexRequiredWidth(block, katexEl);
      if (newReqW > availW) {
        const target = displayEl || katexEl;
        const unscaledH = target.getBoundingClientRect().height;
        const s = (availW / newReqW) * 0.98;
        const wrapper = document.createElement('div');
        wrapper.style.width = Math.ceil(newReqW * s) + 'px';
        wrapper.style.height = Math.ceil(unscaledH * s) + 'px';
        wrapper.style.margin = '0 auto';
        wrapper.style.overflow = 'visible';

        target.style.width = Math.ceil(newReqW) + 'px';
        target.style.transformOrigin = 'top left';
        target.style.transform = 'scale(' + s.toFixed(4) + ')';

        target.parentNode.insertBefore(wrapper, target);
        wrapper.appendChild(target);
      }
    }
  }

  // Keep inline math `display: inline` for natural KaTeX line breaks; only shrink if a single
  // unbreakable inline math atom exceeds the full card content width.
  for (const inlineMath of staging.querySelectorAll('.math-inline')) {
    const k = inlineMath.querySelector('.katex');
    if (!k) continue;
    const bases = Array.from(k.querySelectorAll('.katex-html > .base'));
    let widestAtom = 0;
    for (const b of bases) {
      const w = b.getBoundingClientRect().width;
      if (w > widestAtom) widestAtom = w;
    }
    const maxW = contentWidth - 8;
    if (widestAtom > maxW) {
      const curPx = parseFloat(getComputedStyle(k).fontSize) || baseFontPx;
      const ratio = (maxW / widestAtom) * 0.96;
      k.style.fontSize = Math.max(8.5, curPx * ratio).toFixed(2) + 'px';
    }
  }

  // Auto-scale wide HeroUI tables
  for (const wrap of staging.querySelectorAll('.table-wrap')) {
    const tbl = wrap.querySelector('table');
    if (!tbl) continue;
    const availTblW = wrap.clientWidth - 6;
    if (tbl.scrollWidth > availTblW && availTblW > 0) {
      const curPx = parseFloat(getComputedStyle(tbl).fontSize) || baseFontPx * 0.86;
      const ratio = (availTblW / tbl.scrollWidth) * 0.95;
      tbl.style.fontSize = Math.max(9.5, curPx * ratio).toFixed(2) + 'px';
    }
  }

  function fitsInBody(body) {
    const last = body.lastElementChild;
    if (!last) return true;
    const bStyle = getComputedStyle(body);
    const padBottom = parseFloat(bStyle.paddingBottom) || 0;
    const bodyRect = body.getBoundingClientRect();
    const limitBottom = bodyRect.bottom - padBottom + 0.5;
    const lastRect = last.getBoundingClientRect();
    return body.scrollHeight <= body.clientHeight + 1 && lastRect.bottom <= limitBottom;
  }

  function remainingSpace(body) {
    const bStyle = getComputedStyle(body);
    const padBottom = parseFloat(bStyle.paddingBottom) || 0;
    const padTop = parseFloat(bStyle.paddingTop) || 0;
    const bodyRect = body.getBoundingClientRect();
    const usableBottom = bodyRect.bottom - padBottom;
    const last = body.lastElementChild;
    if (!last) return usableBottom - (bodyRect.top + padTop);
    return usableBottom - last.getBoundingClientRect().bottom;
  }

  function usableHeight(body) {
    const bStyle = getComputedStyle(body);
    return (
      body.clientHeight -
      (parseFloat(bStyle.paddingTop) || 0) -
      (parseFloat(bStyle.paddingBottom) || 0)
    );
  }

  /**
   * Tokenize a paragraph's childNodes into DOM-preserving chunks.
   * Fine-grained mode (`fineGrained = true`) splits text down to clauses/words/CJK characters
   * while STILL preserving inline DOM elements (like `.math-inline`, `<code>`, `<strong>`) intact!
   */
  function buildParagraphChunks(pEl, fineGrained) {
    const chunks = [];
    const regex = fineGrained
      ? /[a-zA-Z0-9_]+|\s+|[\u4e00-\u9fff]|[^a-zA-Z0-9_\s\u4e00-\u9fff]/g
      : /[^。！？；.!?\n]+[。！？；.!?\n]*|\s+/g;

    for (const node of Array.from(pEl.childNodes)) {
      if (node.nodeType === Node.TEXT_NODE) {
        const text = node.textContent || '';
        const parts = text.match(regex);
        if (parts) {
          for (const part of parts) {
            chunks.push({ type: 'text', text: part });
          }
        }
      } else {
        chunks.push({ type: 'node', node: node.cloneNode(true) });
      }
    }
    return chunks;
  }

  /**
   * Split an element (typically <p>) at sentence boundaries (or fine-grained clause/character
   * boundaries when `allowHardSplit` is true), always preserving inline KaTeX & code DOM nodes.
   */
  function splitParagraphCleanly(pEl, body, allowHardSplit) {
    let chunks = buildParagraphChunks(pEl, false);
    let usingFineChunks = false;

    if (chunks.length < 2 && allowHardSplit) {
      chunks = buildParagraphChunks(pEl, true);
      usingFineChunks = true;
    }

    if (chunks.length < 2) return null;

    const tryFindSplit = (chunkList, hardMode) => {
      const testP = pEl.cloneNode(false);
      body.appendChild(testP);
      let bestCount = 0;
      const minPrefixHeight = parseFloat(bodyStyle.lineHeight) * 1.85;

      for (let i = 0; i < chunkList.length - 1; i++) {
        const ch = chunkList[i];
        if (ch.type === 'text') {
          testP.appendChild(document.createTextNode(ch.text));
        } else {
          testP.appendChild(ch.node.cloneNode(true));
        }

        if (!fitsInBody(body)) {
          break;
        }

        const endsWithSentence =
          ch.type === 'text' && /[。！？；.!?][”’」』）)]*\s*$/.test(ch.text);
        if (endsWithSentence || hardMode) {
          if (hardMode || testP.getBoundingClientRect().height >= minPrefixHeight) {
            bestCount = i + 1;
          }
        }
      }
      testP.remove();
      return bestCount;
    };

    let bestCount = tryFindSplit(chunks, allowHardSplit);

    // If coarse sentence chunks couldn't fit even the first sentence on an empty card, refine
    if ((bestCount === 0 || bestCount >= chunks.length) && allowHardSplit && !usingFineChunks) {
      chunks = buildParagraphChunks(pEl, true);
      bestCount = tryFindSplit(chunks, true);
    }

    if (bestCount === 0 || bestCount >= chunks.length) return null;

    const p1 = pEl.cloneNode(false);
    const p2 = pEl.cloneNode(false);
    for (let i = 0; i < chunks.length; i++) {
      const target = i < bestCount ? p1 : p2;
      const ch = chunks[i];
      if (ch.type === 'text') {
        const txt = i === bestCount ? ch.text.replace(/^\s+/, '') : ch.text;
        if (txt) target.appendChild(document.createTextNode(txt));
      } else {
        target.appendChild(ch.node.cloneNode(true));
      }
    }

    if (!p1.innerHTML.trim() || !p2.innerHTML.trim()) return null;
    return [p1, p2];
  }

  /**
   * Split an oversized .code-card cleanly by .code-line spans, adding a HeroUI CONT. chip.
   */
  function splitCodeCard(codeCard, body) {
    const lines = Array.from(codeCard.querySelectorAll('.code-line'));
    if (lines.length < 2) return null;

    const makeShell = (isCont) => {
      const shell = codeCard.cloneNode(false);
      const header = codeCard.querySelector('.code-header').cloneNode(true);
      if (isCont) {
        let chipsWrap = header.querySelector('.code-chips');
        if (!chipsWrap) {
          chipsWrap = document.createElement('div');
          chipsWrap.className = 'code-chips';
          header.appendChild(chipsWrap);
        }
        if (!chipsWrap.querySelector('.code-cont-chip')) {
          const contChip = document.createElement('span');
          contChip.className = 'chip chip--sm chip--accent chip--soft code-lang-chip code-cont-chip';
          contChip.innerHTML = '<span class="chip__label">CONT.</span>';
          chipsWrap.appendChild(contChip);
        }
      }
      const pre = document.createElement('pre');
      pre.className = 'hljs';
      const code = document.createElement('code');
      pre.appendChild(code);
      shell.appendChild(header);
      shell.appendChild(pre);
      return { shell, code };
    };

    const first = makeShell(false);
    body.appendChild(first.shell);

    let splitIdx = 0;
    for (let i = 0; i < lines.length; i++) {
      first.code.appendChild(lines[i].cloneNode(true));
      if (!fitsInBody(body)) {
        first.code.lastElementChild.remove();
        break;
      }
      splitIdx = i + 1;
    }

    first.shell.remove();
    if (splitIdx === 0 || splitIdx >= lines.length) return null;

    const second = makeShell(true);
    for (let i = splitIdx; i < lines.length; i++) {
      second.code.appendChild(lines[i].cloneNode(true));
    }

    return [first.shell, second.shell];
  }

  /**
   * Split an oversized multi-block HeroUI Alert (`.md-alert`) across cards if needed.
   */
  function splitAlertCard(alertEl, body) {
    const desc = alertEl.querySelector('.alert__description');
    if (!desc || desc.children.length < 2) return null;
    const descChildren = Array.from(desc.children);

    const makeAlertShell = (isCont) => {
      const shell = alertEl.cloneNode(false);
      const indicator = alertEl.querySelector('.alert__indicator');
      if (indicator) shell.appendChild(indicator.cloneNode(true));
      const content = document.createElement('div');
      content.className = 'alert__content';
      const origTitle = alertEl.querySelector('.alert__title');
      if (origTitle) {
        const titleClone = origTitle.cloneNode(true);
        if (isCont && !titleClone.dataset.contMarked) {
          titleClone.dataset.contMarked = '1';
          titleClone.insertAdjacentHTML('beforeend', ' <span style="opacity:0.65;font-weight:500;">(CONT.)</span>');
        }
        content.appendChild(titleClone);
      }
      const newDesc = document.createElement('div');
      newDesc.className = 'alert__description';
      content.appendChild(newDesc);
      shell.appendChild(content);
      return { shell, desc: newDesc };
    };

    const first = makeAlertShell(false);
    body.appendChild(first.shell);

    let moved = 0;
    for (const ch of descChildren) {
      first.desc.appendChild(ch.cloneNode(true));
      if (!fitsInBody(body)) {
        first.desc.lastElementChild.remove();
        break;
      }
      moved++;
    }

    first.shell.remove();
    if (moved === 0 || moved >= descChildren.length) return null;

    const second = makeAlertShell(true);
    for (let i = moved; i < descChildren.length; i++) {
      second.desc.appendChild(descChildren[i].cloneNode(true));
    }

    return [first.shell, second.shell];
  }

  /**
   * Pull dangling headings, trailing dividers, or short ":" lead-in lines onto the next card
   * so they remain paired with the content that triggered the page break.
   */
  function extractTrailingOrphans(body, nextNode) {
    const carried = [];

    while (body.lastElementChild && isDivider(body.lastElementChild)) {
      body.lastElementChild.remove();
    }

    for (let step = 0; step < 2; step++) {
      const last = body.lastElementChild;
      if (!last || body.children.length <= 1) break;

      const upcoming = carried.length > 0 ? carried[0] : nextNode;

      if (isHeading(last)) {
        last.remove();
        carried.unshift(last);
        continue;
      }

      if (
        last.tagName === 'P' &&
        isLeadInTarget(upcoming) &&
        isShortLeadInText(last.textContent, last.getBoundingClientRect().height)
      ) {
        last.remove();
        carried.unshift(last);
        continue;
      }

      if (
        (last.tagName === 'UL' || last.tagName === 'OL') &&
        last.children.length > 1 &&
        upcoming &&
        (upcoming.classList.contains('math-block') ||
          upcoming.classList.contains('code-card') ||
          upcoming.classList.contains('mermaid-card'))
      ) {
        const lastLi = last.lastElementChild;
        if (lastLi && isShortLeadInText(lastLi.textContent, lastLi.getBoundingClientRect().height)) {
          const contList = document.createElement(last.tagName);
          if (last.tagName === 'OL') {
            const baseStart = parseInt(last.getAttribute('start') || '1', 10);
            contList.setAttribute('start', String(baseStart + last.children.length - 1));
          }
          lastLi.remove();
          contList.appendChild(lastLi);
          carried.unshift(contList);
          continue;
        }
      }

      break;
    }

    while (body.lastElementChild && isDivider(body.lastElementChild)) {
      body.lastElementChild.remove();
    }

    return carried;
  }

  const queue = Array.from(staging.children);
  const cards = [];
  let currentCard = createCard(true, startsWithH1);
  cards.push(currentCard);

  function startNewCard() {
    while (currentCard.body.lastElementChild && isDivider(currentCard.body.lastElementChild)) {
      currentCard.body.lastElementChild.remove();
    }
    currentCard = createCard(false, false);
    cards.push(currentCard);
  }

  let guard = 0;
  const MAX_STEPS = 5000;

  while (queue.length > 0 && guard++ < MAX_STEPS) {
    const node = queue.shift();
    const body = currentCard.body;
    const isEmpty = body.children.length === 0;

    if (isManualBreak(node)) {
      if (!isEmpty) startNewCard();
      continue;
    }

    if (isDivider(node)) {
      if (cfg.splitHr) {
        if (!isEmpty) startNewCard();
        continue;
      }
      if (isEmpty) continue;
    }

    if (cfg.splitHeading > 0 && isHeading(node) && headingLevel(node) <= cfg.splitHeading) {
      if (!isEmpty) {
        startNewCard();
        queue.unshift(node);
        continue;
      }
    }

    body.appendChild(node);
    if (fitsInBody(body)) {
      continue;
    }

    node.remove();

    // Split UL / OL cleanly between <li> items
    if (node.tagName === 'UL' || node.tagName === 'OL') {
      const items = Array.from(node.children);
      if (items.length > 1) {
        const startNum = node.tagName === 'OL' ? parseInt(node.getAttribute('start') || '1', 10) : 1;
        const partial = document.createElement(node.tagName);
        if (node.tagName === 'OL') partial.setAttribute('start', String(startNum));
        body.appendChild(partial);

        let moved = 0;
        for (const li of items) {
          partial.appendChild(li);
          if (!fitsInBody(body)) {
            li.remove();
            break;
          }
          moved++;
        }

        if (moved > 0 && moved < items.length) {
          const rest = document.createElement(node.tagName);
          if (node.tagName === 'OL') rest.setAttribute('start', String(startNum + moved));
          for (let i = moved; i < items.length; i++) {
            rest.appendChild(items[i]);
          }
          const carried = extractTrailingOrphans(body, rest);
          startNewCard();
          queue.unshift(...carried, rest);
          continue;
        }

        partial.remove();
        for (const li of items) {
          node.appendChild(li);
        }
      }
    }

    // Sentence-boundary split for long paragraphs when generous space remains
    if (node.tagName === 'P') {
      const rem = remainingSpace(body);
      const uH = usableHeight(body);
      if (!isEmpty && rem >= uH * 0.34) {
        const split = splitParagraphCleanly(node, body, false);
        if (split) {
          body.appendChild(split[0]);
          const carried = extractTrailingOrphans(body, split[1]);
          startNewCard();
          queue.unshift(...carried, split[1]);
          continue;
        }
      }
    }

    if (!isEmpty) {
      const carried = extractTrailingOrphans(body, node);
      startNewCard();
      queue.unshift(...carried, node);
      continue;
    }

    // Current card IS empty, yet this single block still overflows
    if (node.tagName === 'P') {
      const split = splitParagraphCleanly(node, body, true);
      if (split) {
        body.appendChild(split[0]);
        startNewCard();
        queue.unshift(split[1]);
        continue;
      }
    }

    if (node.classList.contains('code-card')) {
      const split = splitCodeCard(node, body);
      if (split) {
        body.appendChild(split[0]);
        startNewCard();
        queue.unshift(split[1]);
        continue;
      }
    }

    if (node.classList.contains('md-alert')) {
      const split = splitAlertCard(node, body);
      if (split) {
        body.appendChild(split[0]);
        startNewCard();
        queue.unshift(split[1]);
        continue;
      }
    }

    if (node.tagName === 'BLOCKQUOTE' && node.children.length > 1) {
      const qChildren = Array.from(node.children);
      const q1 = document.createElement('blockquote');
      body.appendChild(q1);
      let moved = 0;
      for (const ch of qChildren) {
        q1.appendChild(ch);
        if (!fitsInBody(body)) {
          ch.remove();
          break;
        }
        moved++;
      }
      if (moved > 0 && moved < qChildren.length) {
        const q2 = document.createElement('blockquote');
        for (let i = moved; i < qChildren.length; i++) q2.appendChild(qChildren[i]);
        startNewCard();
        queue.unshift(q2);
        continue;
      }
      q1.remove();
      for (const ch of qChildren) node.appendChild(ch);
    }

    // Safety valve for oversized indivisible blocks
    body.appendChild(node);
    const maxH = usableHeight(body);
    const actualH = node.getBoundingClientRect().height;
    if (actualH > maxH && maxH > 0) {
      const s = (maxH / actualH) * 0.96;
      node.style.transform = 'scale(' + s.toFixed(4) + ')';
      node.style.transformOrigin = 'top left';
      node.style.width = (100 / s).toFixed(2) + '%';
    }
  }

  while (cards.length > 1 && cards[cards.length - 1].body.children.length === 0) {
    const emptyCard = cards.pop();
    emptyCard.frame.remove();
  }

  const total = cards.length;
  const padLen = total >= 100 ? 3 : 2;
  const fmt = (n) => String(n).padStart(padLen, '0');

  cards.forEach((card, idx) => {
    const num = idx + 1;
    const pct = (num / total) * 100;
    const label = fmt(num) + ' / ' + fmt(total);

    const counter = card.footer.querySelector('.page-counter');
    if (counter) counter.textContent = label;

    const progressEl = card.footer.querySelector('.footer-progress');
    if (progressEl) progressEl.setAttribute('aria-valuenow', pct.toFixed(0));

    const fill = card.footer.querySelector('.progress-bar__fill');
    if (fill) fill.style.width = pct.toFixed(2) + '%';

    const hdrPage = card.header.querySelector('.card-header-page');
    if (hdrPage) hdrPage.textContent = cfg.showFooter ? '' : label;
  });

  document.getElementById('staging-host').remove();

  return {
    pageCount: total,
    cardWidth: cards[0] ? Math.round(cards[0].frame.getBoundingClientRect().width) : 0,
    cardHeight: cards[0] ? Math.round(cards[0].frame.getBoundingClientRect().height) : 0,
  };
};
