window.__paginateCards = async function paginateCards() {
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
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

    const paper = document.createElement('div');
    paper.className = 'card-paper' + (isFirst ? ' is-first' : '');

    const hideHeaderOnThisPage = !cfg.showHeader || (isFirst && startsWithH1) || !cfg.docTitle;
    if (!hideHeaderOnThisPage) {
      paper.classList.add('has-header');
    }

    const header = document.createElement('div');
    header.className = 'card-header' + (hideHeaderOnThisPage ? ' hidden' : '');
    header.innerHTML =
      '<div class="card-header-title"><span class="card-header-dot"></span><span></span></div>' +
      '<div class="card-header-page"></div>';
    header.querySelector('.card-header-title span:last-child').textContent = cfg.docTitle || '';

    const body = document.createElement('div');
    body.className = 'card-body md-content';

    const footer = document.createElement('div');
    footer.className = 'card-footer' + (cfg.showFooter ? '' : ' hidden');
    footer.innerHTML =
      '<div class="progress-track"><div class="progress-fill"></div></div>' +
      '<div class="page-counter"></div>';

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

  // Constrain images to max card content height
  for (const img of staging.querySelectorAll('img')) {
    img.style.maxHeight = Math.floor(normalBodyHeight * 0.72) + 'px';
    img.style.objectFit = 'contain';
  }

  // Auto-scale wide display math blocks so they never clip horizontally
  for (const block of staging.querySelectorAll('.math-block')) {
    const inner = block.querySelector('.katex-display > .katex') || block.querySelector('.katex');
    if (!inner) continue;
    const availW = block.clientWidth - 20;
    if (availW <= 0) continue;
    const actualW = inner.scrollWidth;
    if (actualW > availW) {
      const ratio = (availW / actualW) * 0.96;
      const clampedEm = Math.max(0.56, ratio * 1.06);
      inner.style.fontSize = clampedEm.toFixed(3) + 'em';
      // Re-check after font-size adjustment
      const newW = inner.scrollWidth;
      if (newW > availW) {
        const s = (availW / newW) * 0.97;
        inner.style.display = 'inline-block';
        inner.style.transform = 'scale(' + s.toFixed(4) + ')';
        inner.style.transformOrigin = 'center center';
        const rect = inner.getBoundingClientRect();
        block.style.minHeight = Math.ceil(rect.height + 20) + 'px';
      }
    }
  }

  // Auto-scale overly wide inline math expressions
  for (const inlineMath of staging.querySelectorAll('.math-inline')) {
    const k = inlineMath.querySelector('.katex');
    if (!k) continue;
    const maxW = contentWidth - 8;
    if (k.scrollWidth > maxW) {
      const ratio = (maxW / k.scrollWidth) * 0.96;
      k.style.fontSize = Math.max(0.62, ratio).toFixed(3) + 'em';
    }
  }

  // Auto-scale wide tables
  for (const wrap of staging.querySelectorAll('.table-wrap')) {
    const tbl = wrap.querySelector('table');
    if (!tbl) continue;
    if (tbl.scrollWidth > contentWidth) {
      const ratio = contentWidth / tbl.scrollWidth;
      tbl.style.fontSize = Math.max(0.66, ratio * 0.88).toFixed(3) + 'em';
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
   * Split an element (typically <p>) at sentence boundaries (preserving atomic inline elements
   * like .katex, <code>, <strong>) so a prefix fits in the current body.
   * Returns [prefixEl, remainderEl] or null if no clean split is possible.
   */
  function splitParagraphCleanly(pEl, body, allowHardSplit) {
    const chunks = [];
    for (const node of Array.from(pEl.childNodes)) {
      if (node.nodeType === Node.TEXT_NODE) {
        const text = node.textContent || '';
        const parts = text.match(/[^。！？；.!?\n]+[。！？；.!?\n]*|\s+/g);
        if (parts) {
          for (const part of parts) {
            chunks.push({ type: 'text', text: part });
          }
        }
      } else {
        chunks.push({ type: 'node', node: node.cloneNode(true) });
      }
    }

    if (chunks.length < 2) {
      if (!allowHardSplit) return null;
      const raw = pEl.textContent || '';
      if (raw.length < 20) return null;
      const testP = pEl.cloneNode(false);
      body.appendChild(testP);
      let lo = 1;
      let hi = raw.length - 1;
      let best = 0;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        testP.textContent = raw.slice(0, mid);
        if (fitsInBody(body)) {
          best = mid;
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }
      testP.remove();
      if (best < 10) return null;
      const p1 = pEl.cloneNode(false);
      p1.textContent = raw.slice(0, best).trimEnd();
      const p2 = pEl.cloneNode(false);
      p2.textContent = raw.slice(best).trimStart();
      return [p1, p2];
    }

    const testP = pEl.cloneNode(false);
    body.appendChild(testP);
    let bestCount = 0;
    const minPrefixHeight = parseFloat(bodyStyle.lineHeight) * 1.9;

    for (let i = 0; i < chunks.length - 1; i++) {
      const ch = chunks[i];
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
      if (endsWithSentence || allowHardSplit) {
        if (allowHardSplit || testP.getBoundingClientRect().height >= minPrefixHeight) {
          bestCount = i + 1;
        }
      }
    }
    testP.remove();

    if (bestCount === 0 || bestCount >= chunks.length) return null;

    const p1 = pEl.cloneNode(false);
    const p2 = pEl.cloneNode(false);
    for (let i = 0; i < chunks.length; i++) {
      const target = i < bestCount ? p1 : p2;
      const ch = chunks[i];
      if (ch.type === 'text') {
        const txt = i === bestCount ? ch.text.replace(/^\s+/, '') : ch.text;
        target.appendChild(document.createTextNode(txt));
      } else {
        target.appendChild(ch.node.cloneNode(true));
      }
    }

    if (!p1.textContent.trim() || !p2.textContent.trim()) return null;
    return [p1, p2];
  }

  /**
   * Split an oversized .code-card cleanly by .code-line spans.
   */
  function splitCodeCard(codeCard, body) {
    const lines = Array.from(codeCard.querySelectorAll('.code-line'));
    if (lines.length < 2) return null;

    const lang = codeCard.getAttribute('data-lang') || '';
    const makeShell = (isCont) => {
      const shell = codeCard.cloneNode(false);
      const header = codeCard.querySelector('.code-header').cloneNode(true);
      if (isCont) {
        const langEl = header.querySelector('.code-lang');
        if (langEl) {
          langEl.textContent = (lang ? lang + ' · ' : '') + 'CONT.';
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
        (upcoming.classList.contains('math-block') || upcoming.classList.contains('code-card'))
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
    const label = fmt(num) + ' / ' + fmt(total);
    const counter = card.footer.querySelector('.page-counter');
    if (counter) counter.textContent = label;
    const fill = card.footer.querySelector('.progress-fill');
    if (fill) fill.style.width = ((num / total) * 100).toFixed(2) + '%';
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
