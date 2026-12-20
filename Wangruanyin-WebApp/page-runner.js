// page-runner.js
// Wangruanyin website viewer — runs INSIDE a fetched website after the hosting
// app's engine bootstrap loads the engine scripts into the sandboxed iframe.
// Mirrors the extension's content.js: pinyin annotations, sentence
// translation, HSK colour coding, selection popup and read-aloud, all
// operated from a small floating panel injected into the page.
(() => {
  'use strict';
  if (window.__WRY_PAGE_RUNNER__) return;
  window.__WRY_PAGE_RUNNER__ = true;

  const CHINESE_RE = (window.WryAnnotator && window.WryAnnotator.CHINESE_RE) || /[\u4e00-\u9fff]/;
  // Standalone punctuation tokens (e.g. a final "。" inside its own inline-block
  // span) belong to the surrounding sentence and must stay in place after it.
  const CJK_PUNCT_ONLY_RE = /^[\s\u3000-\u303f\uff01-\uff0f\uff1a-\uff20\uff3b-\uff40\uff5b-\uff65"'“”‘’…—–·.,!?;:()\[\]{}<>\/\\|-]+$/;
  function isCjkPunctuationOnly(text) {
    return !!(text && text.trim() && !CHINESE_RE.test(text) && CJK_PUNCT_ONLY_RE.test(text));
  }
  const A = window.WryAnnotator;
  const LAYOUT_SKIP_SELECTOR =
    '#wry-page-panel, #wry-translation-popup, #wry-reopen, .zh-sentence, .wry-tr-block, .wry-hsk-span, .wry-hsk-run, wry-hsk, ' +
    'script, style, noscript, template, svg, canvas, video, audio, textarea, input, select, option, [contenteditable="true"]';

  const LANGS = [
    ['en', 'English'], ['es', 'Spanish'], ['fr', 'French'], ['de', 'German'],
    ['it', 'Italian'], ['pt', 'Portuguese'], ['ru', 'Russian'], ['ja', 'Japanese'],
    ['ko', 'Korean'], ['nl', 'Dutch'], ['pl', 'Polish'], ['tr', 'Turkish']
  ];

  // --- state (mirrors content.js) ---
  let settings = {
    pinyin: false, translation: false, selection: true,
    lang: 'en', hsk: 'off', disabled: [], hskHighlight: false
  };
  let isEnabled = false;         // pinyin annotations master
  let isPageProcessed = false;
  let selectionEnabled = true;
  let targetLang = 'en';
  let hskMode = 'off';
  let hskDisabledLevels = [];
  let hskHighlight = false;      // standalone HSK highlight (no translation)
  let processing = false;

  // Per-site persistence — like the extension's chrome.storage: toggles changed
  // in the floating panel are remembered for that website in the site's own
  // localStorage and re-applied the next time 网软音 is applied on that site.
  // v2 prefix: ignore stale pre-annotation defaults saved by older versions.
  let defaultSettings = null;
  const SITE_KEY_PREFIX = 'wry_site_prefs_v2_';

  function siteKey() {
    const host = (location.hostname || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
    const safe = (host || 'local').slice(0, 60);
    let h = 0;
    for (let i = 0; i < safe.length; i++) h = ((h << 5) - h + safe.charCodeAt(i)) | 0;
    return SITE_KEY_PREFIX + (h >>> 0);
  }

  function loadSavedSettings() {
    try {
      const raw = window.localStorage.getItem(siteKey());
      if (!raw) return null;
      const o = JSON.parse(raw);
      if (o && typeof o === 'object') return o;
    } catch (e) { /* storage blocked / corrupt */ }
    return null;
  }

  function saveSettings() {
    try {
      window.localStorage.setItem(siteKey(), JSON.stringify({
        pinyin: isEnabled,
        translation: settings.translation === true,
        selection: selectionEnabled,
        lang: targetLang,
        hsk: hskMode,
        disabled: hskDisabledLevels.slice(),
        hskHighlight: hskHighlight
      }));
    } catch (e) { /* storage blocked on this site */ }
  }

  const transCache = {};
  let transLang = null;

  function setHskState() {
    if (A && A.setHskState) A.setHskState(hskMode, hskDisabledLevels);
  }

  // --- translation ----------------------------------------------------------
  function getTranslation(text) {
    const key = targetLang + '|' + text;
    if (Object.prototype.hasOwnProperty.call(transCache, key)) return Promise.resolve(transCache[key]);
    return WryTranslator.translate(text, targetLang).then((t) => {
      transCache[key] = t;
      return t;
    }).catch(() => '');
  }

  // --- text walking & page annotation ----------------------------------------
  function walkTextNodes(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null, false);
    const nodes = [];
    let node;
    while ((node = walker.nextNode())) {
      const el = node.parentElement;
      if (!el || !CHINESE_RE.test(node.nodeValue)) continue;
      // Never annotate/translate Wangruanyin's own panel, popup, or non-content text.
      if (el.closest && el.closest('#wry-page-panel, #wry-translation-popup, #wry-reopen, .zh-sentence, .wry-tr-block, script, style, noscript, textarea, input, select, option, [contenteditable="true"]')) continue;
      nodes.push(node);
    }
    return nodes;
  }

  // --- layout-preserving translation (no pinyin / HSK wrappers) --------------
  // Original text nodes are left completely untouched. Each block-level text
  // host gets one translation block appended inside it, so the page only grows
  // vertically and existing columns / flex items / inline flow are preserved.
  const FLEX_GRID_RE = /(^|\s)(-webkit-box|-webkit-inline-box|-moz-box|flex|inline-flex|grid|inline-grid)(\s|$)/;
  const LAYOUT_CONTAINER_RE = /(^|\s)(contents|ruby|table|inline-table|table-row|table-row-group|table-header-group|table-footer-group|table-column|table-column-group)(\s|$)/;

  function displayOf(el) {
    try { return getComputedStyle(el).display || 'block'; } catch (e) { return 'block'; }
  }

  function hasInFlowBlockChild(el) {
    for (const child of el.children) {
      if (/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|LINK|META)$/.test(child.tagName)) continue;
      let cs;
      try { cs = getComputedStyle(child); } catch (e) { continue; }
      const d = cs.display || '';
      if (!d || d === 'none' || d === 'contents') continue;
      if (cs.position === 'absolute' || cs.position === 'fixed') continue;
      if (d === 'inline' || d.indexOf('inline') === 0) continue;
      return true;
    }
    return false;
  }

  function isAtomicInlineDisplay(display) {
    return /^(inline-block|inline-flex|inline-grid|inline-table|-webkit-inline-box|-moz-inline-box|inline-list-item)$/.test(display);
  }

  // Absolutely/fixed positioned boxes are often anchored to the bottom edge
  // (overlay captions, floating bars). Chrome reports computed `top` as a used
  // px value in that case, so probe by briefly clearing the insets.
  const bottomAnchorCache = new WeakMap();
  function isBottomAnchored(el) {
    if (bottomAnchorCache.has(el)) return bottomAnchorCache.get(el);
    let cs;
    try { cs = getComputedStyle(el); } catch (e) { return false; }
    if (cs.position !== 'absolute' && cs.position !== 'fixed') {
      bottomAnchorCache.set(el, false);
      return false;
    }
    let result = false;
    if (cs.top === 'auto' && cs.bottom !== 'auto') {
      result = true;
    } else if (cs.bottom !== 'auto') {
      const prevStyle = el.getAttribute('style');
      try {
        const r0 = el.getBoundingClientRect();
        el.style.setProperty('top', 'auto', 'important');
        const r1 = el.getBoundingClientRect();
        if (Math.abs(r1.top - r0.top) <= 0.5 && Math.abs(r1.height - r0.height) <= 0.5) {
          el.style.setProperty('bottom', 'auto', 'important');
          const r2 = el.getBoundingClientRect();
          if (Math.abs(r2.top - r0.top) > 0.5) result = true;
        }
      } catch (e) {
      } finally {
        if (prevStyle === null) el.removeAttribute('style');
        else el.setAttribute('style', prevStyle);
      }
    }
    bottomAnchorCache.set(el, result);
    return result;
  }

  function isLayoutContainerDisplay(display) {
    return LAYOUT_CONTAINER_RE.test(display) || FLEX_GRID_RE.test(display);
  }

  // Can this parent take a block translation as a normal sibling without
  // turning it into a flex/grid item or invalid table child?
  function canHostBlockSibling(parent) {
    if (!parent) return false;
    if (parent === document.body || parent === document.documentElement) return true;
    const d = displayOf(parent);
    return d !== 'none' && d !== 'inline' && !isLayoutContainerDisplay(d);
  }

  function hasVerticalWriting(el) {
    try {
      const wm = getComputedStyle(el).writingMode || '';
      return wm.indexOf('vertical') === 0 || wm.indexOf('sideways') === 0;
    } catch (e) { return false; }
  }

  function hasLineClamp(el) {
    try {
      const cs = getComputedStyle(el);
      return (cs.webkitLineClamp && cs.webkitLineClamp !== 'none') ||
        (cs.lineClamp && cs.lineClamp !== 'none');
    } catch (e) { return false; }
  }

  // Some hosts cannot safely contain a block child: vertical writing, line
  // clamps and fixed-height fixed/sticky bars would turn, clip or confine the
  // translation. Place the block directly after those hosts instead.
  function shouldPlaceOutside(el) {
    if (hasVerticalWriting(el) || hasLineClamp(el)) return true;
    try {
      const cs = getComputedStyle(el);
      if (cs.position === 'fixed' || cs.position === 'sticky') {
        return cs.height !== 'auto' || cs.maxHeight !== 'none' ||
          cs.overflowX !== 'visible' || cs.overflowY !== 'visible';
      }
    } catch (e) {}
    return false;
  }

  // A translation nested inside a constrained fixed/sticky bar would be clipped
  // (or stretch the bar over the page). Hand the block to the bar itself and
  // place it right after the bar in normal flow instead.
  function constrainedFixedAncestor(el) {
    let cur = el && el.parentElement;
    while (cur && cur !== document.body && cur !== document.documentElement) {
      let cs;
      try { cs = getComputedStyle(cur); } catch (e) { return null; }
      if (cs.position === 'fixed' || cs.position === 'sticky') {
        if (cs.height !== 'auto' || cs.maxHeight !== 'none' ||
            cs.overflowX !== 'visible' || cs.overflowY !== 'visible') {
          return cur;
        }
      }
      cur = cur.parentElement;
    }
    return null;
  }

  // Returns { host, after, mode }. `after` means "insert as the next sibling of
  // host" (used for flex/grid/ruby/table containers), otherwise the block goes
  // inside host. Modes:
  //   flow    - normal block child; width is neutralised by CSS (width:0 +
  //             min-width:100%) so shrink-to-fit hosts keep their width.
  //   overlay - inline-level atomic host (inline-block etc.): translation is
  //             absolutely placed under the original text in padding-bottom, so
  //             the host's baseline and horizontal position do not change.
  //   above   - bottom-anchored absolute host: translation is placed above the
  //             original content in padding-top, so the content stays anchored.
  function findLayoutHost(el) {
    let cur = el;
    while (cur && cur.nodeType === 1) {
      if (cur === document.documentElement) return null;
      if (cur === document.body) return { host: cur, after: false, mode: 'flow' };
      const display = displayOf(cur);
      if (display === 'none') return null;

      const fixedAnc = constrainedFixedAncestor(cur);
      if (fixedAnc) {
        if (canHostBlockSibling(fixedAnc.parentElement)) {
          return { host: fixedAnc, after: true, mode: 'after' };
        }
        cur = fixedAnc.parentElement;
        continue;
      }

      // Flex/grid items are blockified by the browser, so a small menu link or
      // tag chip looks like a normal block here. Treat narrow flex items as part
      // of their row and place the translation after the row, not inside each
      // tiny item where every word would wrap onto its own line.
      const parent = cur.parentElement;
      const parentDisplay = parent ? displayOf(parent) : '';
      if (FLEX_GRID_RE.test(parentDisplay) && !hasLineClamp(cur)) {
        const itemWidth = cur.getBoundingClientRect ? cur.getBoundingClientRect().width : 0;
        if (itemWidth < 80 && !hasInFlowBlockChild(cur)) {
          cur = parent;
          continue;
        }
      }

      if (display === 'inline' || display === 'contents') {
        cur = parent;
        continue;
      }

      if (isAtomicInlineDisplay(display)) {
        // Small inline-block tokens (word spans, menu links) are grouped into
        // their surrounding paragraph instead of getting one translation each.
        // Real cards (wide inline-blocks, or flex/grid items with block content)
        // remain their own host so their translation stays under that card.
        const width = cur.getBoundingClientRect ? cur.getBoundingClientRect().width : 0;
        const isFlexItem = FLEX_GRID_RE.test(parentDisplay);
        if (width >= 120 || hasInFlowBlockChild(cur) || (isFlexItem && width >= 80)) {
          if (canHostBlockSibling(parent) && shouldPlaceOutside(cur)) {
            return { host: cur, after: true, mode: 'after' };
          }
          return { host: cur, after: false, mode: 'overlay' };
        }
        cur = parent;
        continue;
      }

      if (isLayoutContainerDisplay(display)) {
        // A block inside flex/grid/table/ruby would become a layout item and
        // squeeze or move the real content. Put the translation directly after
        // the container when its parent is normal flow; otherwise keep climbing.
        if (canHostBlockSibling(parent)) return { host: cur, after: true, mode: 'after' };
        cur = parent;
        continue;
      }

      if (canHostBlockSibling(parent) && shouldPlaceOutside(cur)) {
        return { host: cur, after: true, mode: 'after' };
      }
      // Narrow shrink-to-fit boxes (floated badges, absolute labels, floating
      // tags) would force the translation into a one-word-per-line column and
      // alter the host's own size. Let their wider surrounding block carry it;
      // hosts with real block children (cards, floated columns) keep it.
      let curStyle = null;
      try { curStyle = getComputedStyle(cur); } catch (e) {}
      if (curStyle && (curStyle.float !== 'none' || curStyle.position === 'absolute' || curStyle.position === 'fixed') &&
          !hasInFlowBlockChild(cur)) {
        const r = cur.getBoundingClientRect();
        if (r.width > 0 && r.width < 110 && parent && parent !== document.body && parent !== document.documentElement) {
          cur = parent;
          continue;
        }
      }
      let preMode = 'flow';
      try {
        const pos = curStyle && curStyle.position;
        if ((pos === 'fixed' || pos === 'absolute') && isBottomAnchored(cur)) preMode = 'above';
      } catch (e) {}
      return {
        host: cur,
        after: false,
        mode: preMode
      };
    }
    return null;
  }

  function insertTrBlock(host, block, after) {
    if (after && host.parentNode) {
      host.parentNode.insertBefore(block, host.nextSibling);
      return;
    }
    // Always append at the end of host: inserting between inline siblings
    // would split the original line and shift untranslated text.
    host.appendChild(block);
  }

  function translationTextColor(host) {
    let cur = host;
    while (cur && cur.nodeType === 1) {
      let bg = '';
      try { bg = getComputedStyle(cur).backgroundColor || ''; } catch (e) {}
      const m = bg.match(/rgba?\(\s*(\d+(?:\.\d+)?)[,\s]+(\d+(?:\.\d+)?)[,\s]+(\d+(?:\.\d+)?)(?:[,\s/]+(\d*\.?\d+))?\s*\)/i);
      if (m) {
        const a = m[4] === undefined ? 1 : Number(m[4]);
        if (a > 0.15) {
          const lum = (0.2126 * Number(m[1]) + 0.7152 * Number(m[2]) + 0.0722 * Number(m[3])) / 255;
          return lum < 0.52 ? '#ffffff' : '#0b63b6';
        }
      }
      cur = cur.parentElement;
    }
    return '#0b63b6';
  }

  function prepareHostMode(host, mode) {
    if (!host || !host.setAttribute) return;
    if (mode !== 'overlay' && mode !== 'above') return;
    if (host.getAttribute('data-wry-tr-mode') === mode) return;
    let cs;
    try { cs = getComputedStyle(host); } catch (e) { return; }
    // Read every base metric BEFORE toggling the mode attribute: getComputedStyle
    // returns a live view, and the mode CSS replaces height/padding immediately.
    const r = host.getBoundingClientRect();
    const computedHeight = parseFloat(cs.height) || r.height;
    const boxSizing = cs.boxSizing;
    const position = cs.position;
    const paddingLeft = cs.paddingLeft || '0px';
    const paddingRight = cs.paddingRight || '0px';
    const paddingBottom = cs.paddingBottom || '0px';
    const paddingTop = cs.paddingTop || '0px';
    host.setAttribute('data-wry-tr-mode', mode);
    // Keep the host's own box-sizing: content-box hosts keep their content
    // box height and grow only through padding; border-box hosts need the
    // reserve added to `height` as well. Forcing border-box here would change
    // widths of auto-sized inline-blocks / floats with padding.
    host.style.setProperty('--wry-tr-h-base', (Math.round(computedHeight * 100) / 100) + 'px');
    host.style.setProperty('--wry-tr-h-add', boxSizing === 'border-box' ? 'var(--wry-tr-reserve)' : '0px');
    host.style.setProperty('--wry-tr-pl-base', paddingLeft);
    host.style.setProperty('--wry-tr-pr-base', paddingRight);
    if (mode === 'overlay') {
      if (position === 'static') host.setAttribute('data-wry-tr-relative', 'true');
      host.style.setProperty('--wry-tr-pb-base', paddingBottom);
    } else {
      host.style.setProperty('--wry-tr-pt-base', paddingTop);
    }
  }

  function isTextNodeVisible(node) {
    const el = node.parentElement;
    if (!el) return false;
    let cs;
    try { cs = getComputedStyle(el); } catch (e) { return false; }
    if (cs.visibility === 'hidden' || cs.visibility === 'collapse') return false;
    try {
      const range = document.createRange();
      range.selectNodeContents(node);
      return range.getClientRects().length > 0;
    } catch (e) { return true; }
  }

  function pinyinTextFor(sentence) {
    let out = '';
    for (const ch of Array.from(sentence || '')) {
      if (CHINESE_RE.test(ch)) {
        let py = ch;
        try { py = A.getPinyinForChar ? A.getPinyinForChar(ch) : ch; } catch (e) {}
        if (out && !/\s$/.test(out)) out += ' ';
        out += py;
      } else if (/\s/.test(ch)) {
        if (out && !/\s$/.test(out)) out += ' ';
      } else {
        out += ch;
      }
    }
    return out;
  }

  // Keep translated/pinyin rows visually centered on the original Chinese text
  // (not blindly on the host box, which may be much wider). The block still
  // spans the host width, so long translations wrap naturally, while padding
  // shifts the text column's center onto the source text's center. A minimum
  // column width keeps short labels/badges from becoming one-word-per-line.
  function alignTrBlock(block) {
    const srcNodes = block && block.__wryTrSourceNodes;
    if (!srcNodes || !srcNodes.length) return;
    const br = block.getBoundingClientRect();
    if (!br.width) return;
    let left = Infinity, right = -Infinity, seen = false;
    for (const node of srcNodes) {
      if (!node || !node.isConnected) continue;
      try {
        const range = document.createRange();
        range.selectNodeContents(node);
        const rects = range.getClientRects();
        for (const rect of rects) {
          if (rect.width > 0 && rect.height > 0) {
            if (rect.left < left) left = rect.left;
            if (rect.right > right) right = rect.right;
            seen = true;
          }
        }
      } catch (e) {}
    }
    if (!seen) return;
    const width = br.width;
    const minWidth = Math.min(width, 100);
    let center = (left + right) / 2 - br.left;
    center = Math.max(minWidth / 2, Math.min(width - minWidth / 2, center));
    const delta = center - width / 2;
    const padLeft = Math.max(0, delta * 2);
    const padRight = Math.max(0, -delta * 2);
    block.style.setProperty('--wry-tr-pad-l', (Math.round(padLeft * 100) / 100) + 'px');
    block.style.setProperty('--wry-tr-pad-r', (Math.round(padRight * 100) / 100) + 'px');
  }

  function alignTrBlocks(root) {
    const scope = root || document;
    if (!scope.querySelectorAll) return;
    scope.querySelectorAll('.wry-tr-block').forEach(alignTrBlock);
  }

  function applyLayoutTranslationBlocks() {
    const pending = [];
    const hosts = new Map();
    const leadingPunct = new Map();
    const showPinyin = isEnabled;
    const showTranslation = settings.translation === true;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null, false);
    let node;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (!parent) continue;
      const text = node.nodeValue || '';
      const hasChinese = CHINESE_RE.test(text);
      const punctOnly = !hasChinese && isCjkPunctuationOnly(text);
      if (!hasChinese && !punctOnly) continue;
      if (parent.closest && parent.closest(LAYOUT_SKIP_SELECTOR)) continue;
      if (!isTextNodeVisible(node)) continue;
      const anchor = findLayoutHost(parent);
      const host = anchor && anchor.host;
      if (!host || (host.closest && host.closest(LAYOUT_SKIP_SELECTOR))) continue;
      let rec = hosts.get(host);
      if (!rec) {
        if (!hasChinese) {
          let lead = leadingPunct.get(host);
          if (!lead) { lead = []; leadingPunct.set(host, lead); }
          lead.push(node);
          continue;
        }
        const lead = leadingPunct.get(host) || [];
        rec = {
          texts: lead.map((n) => n.nodeValue || ''),
          nodes: lead.slice(),
          after: !!anchor.after,
          mode: anchor.mode || 'flow'
        };
        hosts.set(host, rec);
        leadingPunct.delete(host);
      }
      rec.texts.push(text);
      rec.nodes.push(node);
    }
    hosts.forEach((rec, host) => {
      const sentences = A.splitIntoSentences(rec.texts.join('')).filter((s) => CHINESE_RE.test(s));
      if (!sentences.length) return;
      const block = document.createElement('span');
      block.className = 'wry-tr-block';
      block.setAttribute('data-wry-tr-block', '1');
      block.setAttribute('data-wry-lang', targetLang);
      const color = translationTextColor(host);
      block.style.setProperty('--wry-tr-color', color);
      block.style.setProperty('--wry-tr-py-color', color === '#ffffff' ? '#e5e7eb' : '#52525b');
      block.__wryTrSourceNodes = rec.nodes;
      for (const sentence of sentences) {
        if (showPinyin) {
          const py = document.createElement('span');
          py.className = 'wry-tr-py';
          py.textContent = pinyinTextFor(sentence);
          block.appendChild(py);
        }
        if (showTranslation) {
          const line = document.createElement('span');
          line.className = 'wry-tr-line';
          line.textContent = '\u2026';
          block.appendChild(line);
          pending.push({ zh: sentence, trEl: line });
        }
      }
      if (!rec.after) prepareHostMode(host, rec.mode);
      insertTrBlock(host, block, rec.after);
    });
    return pending;
  }

  // Keep HSK colouring inline without changing how the page lays out the text.
  // Each original text node gets ONE inline wrapper (so flex/grid parents keep
  // a single item, just like the original text node did); the per-character
  // colour spans live inside that wrapper and only flow inline.
  // Geometry-neutral declarations for HSK wrappers/characters. Inline
  // !important beats site rules like `#host * { margin: 1px !important }` that
  // would otherwise change spacing and shift the page layout when HSK turns on.
  const HSK_NEUTRAL_PROPS = [
    ['display', 'inline'], ['position', 'static'], ['float', 'none'], ['clear', 'none'],
    ['width', 'auto'], ['height', 'auto'], ['min-width', '0'], ['min-height', '0'],
    ['max-width', 'none'], ['max-height', 'none'],
    ['margin', '0'], ['padding', '0'], ['border', '0'], ['box-sizing', 'border-box'],
    ['font', 'inherit'], ['line-height', 'inherit'],
    ['letter-spacing', 'inherit'], ['word-spacing', 'inherit'],
    ['text-transform', 'inherit'], ['text-align', 'inherit'], ['text-indent', 'inherit'],
    ['white-space', 'inherit'], ['text-decoration', 'inherit'], ['text-shadow', 'inherit'],
    ['vertical-align', 'baseline'], ['direction', 'inherit'], ['unicode-bidi', 'normal'],
    ['writing-mode', 'inherit'], ['text-orientation', 'inherit'],
    ['word-break', 'inherit'], ['overflow-wrap', 'inherit'], ['hyphens', 'inherit'],
    ['tab-size', 'inherit'], ['transform', 'none'], ['translate', 'none'],
    ['rotate', 'none'], ['scale', 'none'], ['zoom', '1']
  ];
  const HSK_RUN_ONLY_PROPS = [
    ['background', 'transparent'], ['background-color', 'transparent'], ['background-image', 'none'],
    ['box-shadow', 'none'], ['border-radius', '0'], ['color', 'inherit'],
    ['opacity', '1'], ['filter', 'none'], ['mix-blend-mode', 'normal'],
    ['flex', '0 1 auto'], ['order', '0'], ['align-self', 'auto'], ['justify-self', 'auto'],
    ['grid-row', 'auto'], ['grid-column', 'auto'], ['visibility', 'inherit']
  ];
  function neutralizeHskElement(el, isRun) {
    if (!el || !el.style) return;
    for (const pair of HSK_NEUTRAL_PROPS) el.style.setProperty(pair[0], pair[1], 'important');
    if (isRun) {
      for (const pair of HSK_RUN_ONLY_PROPS) el.style.setProperty(pair[0], pair[1], 'important');
    }
  }

  function wrapTextNodeWithHsk(node) {
    const parent = node.parentNode;
    if (!parent) return null;
    const raw = node.nodeValue || '';
    if (!CHINESE_RE.test(raw)) return null;
    const run = document.createElement('wry-hsk');
    run.className = 'wry-hsk-run';
    run.setAttribute('data-wry-hsk-run', '1');
    neutralizeHskElement(run, true);
    for (const ch of raw) {
      if (CHINESE_RE.test(ch)) {
        const hsk = A.getHskLevel(ch);
        const span = document.createElement('span');
        span.className = 'wry-hsk-span' + (hsk > 0 ? ' hsk-lv' + hsk : '');
        if (hsk > 0) span.title = 'HSK ' + hsk;
        neutralizeHskElement(span, false);
        span.textContent = ch;
        run.appendChild(span);
      } else {
        run.appendChild(document.createTextNode(ch));
      }
    }
    parent.replaceChild(run, node);
    return run;
  }

  // Apply HSK colours inline to the original text in the layout-preserving
  // path (same geometry as the unannotated page). Each translation block's
  // source-node list is updated so centered alignment keeps measuring the
  // coloured text.
  function applyHskColoringInLayout() {
    if (hskMode === 'off' || !A || !A.getHskLevel) return;
    const replaced = new Map();
    const nodes = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null, false);
    let node;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (!parent) continue;
      if (!CHINESE_RE.test(node.nodeValue || '')) continue;
      if (parent.closest && parent.closest(LAYOUT_SKIP_SELECTOR)) continue;
      if (!isTextNodeVisible(node)) continue;
      nodes.push(node);
    }
    for (const n of nodes) {
      const parent = n.parentNode;
      if (!parent || !parent.contains(n)) continue;
      const run = wrapTextNodeWithHsk(n);
      if (run) replaced.set(n, run);
    }
    if (replaced.size) {
      document.querySelectorAll('.wry-tr-block').forEach((block) => {
        const src = block.__wryTrSourceNodes;
        if (!src || !src.length) return;
        const next = [];
        for (const sn of src) {
          if (replaced.has(sn)) next.push(replaced.get(sn));
          else next.push(sn);
        }
        block.__wryTrSourceNodes = next;
      });
    }
  }

  function applyPostLayout() {
    if (!document.querySelector('.wry-tr-block')) return;
    alignTrBlocks(document);
    // Reserve exactly the height of the translation for overlay/above hosts.
    document.querySelectorAll('[data-wry-tr-mode="overlay"], [data-wry-tr-mode="above"]').forEach((host) => {
      const block = host.querySelector(':scope > .wry-tr-block');
      if (!block) return;
      const h = block.getBoundingClientRect().height;
      const reserve = h > 0 ? Math.ceil(h * 100) / 100 + 4 : 0;
      host.style.setProperty('--wry-tr-reserve', reserve + 'px');
    });
    // Expand only ancestors that actually clip or fix the height around a
    // translation. Normal auto-height flow containers already grew on their own.
    for (let iter = 0; iter < 12; iter++) {
      let changed = false;
      const blocks = document.querySelectorAll('.wry-tr-block');
      for (const block of blocks) {
        const br = block.getBoundingClientRect();
        if (br.width === 0 && br.height === 0) continue;
        let cur = block.parentElement;
        while (cur && cur !== document.body && cur !== document.documentElement) {
          if (cur.getAttribute && cur.getAttribute('data-wry-tr-expanded') === 'true') {
            cur = cur.parentElement;
            continue;
          }
          let cs;
          try { cs = getComputedStyle(cur); } catch (e) { break; }
          if (cs.position === 'fixed' || cs.position === 'sticky') {
            cur = cur.parentElement;
            continue;
          }
          const ar = cur.getBoundingClientRect();
          const outside = br.bottom > ar.bottom + 1.5 || br.top < ar.top - 1.5;
          if (outside) {
            const clips = cs.overflowY !== 'visible';
            const maxH = cs.maxHeight !== 'none';
            const lineClamped = hasLineClamp(cur);
            const overflows = cur.clientHeight > 0 && cur.scrollHeight > cur.clientHeight + 1;
            if (clips || maxH || lineClamped || overflows) {
              if (!cur.hasAttribute('data-wry-tr-expanded')) {
                const ch = parseFloat(cs.height);
                // Bottom-anchored (above-mode) translations grow upward and can
                // poke out of a fixed-height clipping parent; enlarge that parent
                // by exactly the overflow so the block stays inside it.
                const baseH = ch > 0 ? ch : ar.height;
                const deficit = br.top < ar.top - 1.5 ? (ar.top - br.top) : 0;
                if (baseH > 0 || deficit > 0) {
                  cur.style.setProperty('--wry-tr-min-h', (Math.round((baseH + deficit) * 100) / 100) + 'px');
                }
              }
              cur.setAttribute('data-wry-tr-expanded', 'true');
              changed = true;
            }
          }
          cur = cur.parentElement;
        }
      }
      if (!changed) break;
    }
  }

  async function translatePending(pending) {
    const MAX_CONCURRENT = 4;
    let idx = 0;
    async function worker() {
      while (idx < pending.length) {
        const item = pending[idx++];
        try {
          const t = await getTranslation(item.zh);
          if (item.trEl && item.trEl.isConnected) item.trEl.textContent = t || '';
        } catch (e) {
          if (item.trEl && item.trEl.isConnected) item.trEl.textContent = '';
        }
      }
    }
    const workers = [];
    for (let i = 0; i < Math.min(MAX_CONCURRENT, pending.length); i++) workers.push(worker());
    await Promise.all(workers);
  }

  async function processPage() {
    if (!shouldProcessPage() || processing) return;
    if (isPageProcessed) return; // never annotate the same page twice (double fetch / boot replay)
    processing = true;
    const pending = []; // { zh, trEl } to translate in the background
    const showPinyin = isEnabled;
    const showTranslation = settings.translation === true;
    const wantRows = showTranslation || showPinyin;
    const selectionOnly = !wantRows && selectionEnabled;
    const layoutMode = wantRows || hskMode !== 'off';
    try {
      if (document.querySelector('.wry-hsk-span, .wry-hsk-run')) removeStandaloneHsk();
      if (layoutMode) {
        if (wantRows) pending.push(...applyLayoutTranslationBlocks());
        // With Translate selection as the only page feature, HSK colours are
        // shown only on the selected/highlighted text in the popup.
        if (hskMode !== 'off' && !selectionOnly) applyHskColoringInLayout();
        isPageProcessed = true;
        setStatus('\u7f51\u8f6f\u97f3 applied to this page.');
      } else {
      const nodes = walkTextNodes(document.body);
      for (const node of nodes) {
        const parent = node.parentNode;
        if (!parent || !parent.contains(node)) continue;
        const original = node.nodeValue;
        if (!original || !original.trim()) continue;
        const sentences = A.splitIntoSentences(original);
        const outer = document.createDocumentFragment();
        for (const sentence of sentences) {
          if (!parent.contains(node)) break;
          // Pinyin appears immediately; the translation is fetched in the
          // background below so a slow/limited Google endpoint never blocks
          // the annotation of the rest of the page. Translation works on its
          // own too: with pinyin OFF only the sentence + translation row are built.
          const frag = A.buildSentenceFragment(sentence, '', {
            showPinyin: showPinyin,
            showTranslation: showTranslation,
            waitTranslation: showTranslation
          });
          if (showTranslation) {
            const trEl = frag.querySelector('.zh-translation');
            if (trEl) pending.push({ zh: sentence, trEl });
          }
          outer.appendChild(frag);
        }
        if (parent.contains(node)) parent.replaceChild(outer, node);
      }
      isPageProcessed = true;
      setStatus('\u7f51\u8f6f\u97f3 applied to this page.');
      }
    } catch (e) {
      console.error('Wangruanyin page error:', e);
    } finally {
      processing = false;
    }

    // Background translations, small fixed concurrency so Google is never flooded
    // and a large page (e.g. a full Wikipedia article) still feels responsive.
    if (pending.length) await translatePending(pending);
    if (isPageProcessed) applyPostLayout();
  }

  function removeAnnotations() {
    stopPageReader(false);
    document.querySelectorAll('.wry-tr-block').forEach((el) => el.remove());
    document.querySelectorAll('.zh-sentence').forEach((el) => {
      const parent = el.parentNode;
      if (!parent) return;
      const chars = [];
      el.querySelectorAll('.zh-char, .zh-pad').forEach((c) => chars.push(c.textContent));
      parent.insertBefore(document.createTextNode(chars.join('')), el);
      parent.removeChild(el);
    });
    document.querySelectorAll('[data-wry-tr-expanded="true"], [data-wry-expanded="true"]').forEach((el) => {
      el.removeAttribute('data-wry-tr-expanded');
      el.removeAttribute('data-wry-expanded');
      el.style.removeProperty('--wry-tr-min-h');
      if (el.getAttribute('style') === '') el.removeAttribute('style');
    });
    document.querySelectorAll('[data-wry-tr-mode], [data-wry-tr-relative]').forEach((el) => {
      el.removeAttribute('data-wry-tr-mode');
      el.removeAttribute('data-wry-tr-relative');
      el.style.removeProperty('--wry-tr-h-base');
      el.style.removeProperty('--wry-tr-h-add');
      el.style.removeProperty('--wry-tr-pb-base');
      el.style.removeProperty('--wry-tr-pt-base');
      el.style.removeProperty('--wry-tr-pl-base');
      el.style.removeProperty('--wry-tr-pr-base');
      el.style.removeProperty('--wry-tr-reserve');
      el.style.removeProperty('--wry-tr-min-h');
      if (el.getAttribute('style') === '') el.removeAttribute('style');
    });
    if (document.querySelector('.wry-hsk-span, .wry-hsk-run')) removeStandaloneHsk();
    document.body.normalize();
    isPageProcessed = false;
  }

  function shouldProcessPage() {
    return isEnabled || settings.translation === true || hskMode !== 'off';
  }

  // Re-annotate after a language / translation / HSK change (mirrors the popup
  // behaviour: drop the annotations and rebuild with the new options).
  function rebuildAnnotation() {
    if (isPageProcessed) removeAnnotations();
    if (shouldProcessPage()) processPage();
  }

  // --- standalone HSK highlight (colours every character, no translation) ----
  function applyStandaloneHsk() {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const el = node.parentElement;
        if (el && el.closest && el.closest('.zh-sentence, .wry-tr-block, .wry-hsk-span, .wry-hsk-run, wry-hsk')) {
          return NodeFilter.FILTER_REJECT;
        }
        return CHINESE_RE.test(node.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
    });
    const nodes = [];
    let node;
    while ((node = walker.nextNode())) nodes.push(node);

    for (const n of nodes) {
      const parent = n.parentNode;
      if (!parent || !parent.contains(n)) continue;
      wrapTextNodeWithHsk(n);
    }
  }
// --- selection translation popup -------------------------------------------
  // Only show/update the popup when a selection has actually been completed
  // (mouse/pointer/touch release or keyboard selection key release). We never
  // open it from 'selectionchange', which fires continuously while the user is
  // still dragging/expanding a selection.
  let lastShownSelection = { text: '', at: 0 };
  const POPUP_PREFS_KEY = 'wry_popup_prefs_v1';
  let popupShowPinyin = true;
  let popupShowTranslation = true;
  try {
    const savedPopupPrefs = JSON.parse(localStorage.getItem(POPUP_PREFS_KEY) || 'null');
    if (savedPopupPrefs && typeof savedPopupPrefs === 'object') {
      if (typeof savedPopupPrefs.pinyin === 'boolean') popupShowPinyin = savedPopupPrefs.pinyin;
      if (typeof savedPopupPrefs.translation === 'boolean') popupShowTranslation = savedPopupPrefs.translation;
    }
  } catch (e) {}
  function savePopupPrefs() {
    try {
      localStorage.setItem(POPUP_PREFS_KEY, JSON.stringify({
        pinyin: popupShowPinyin,
        translation: popupShowTranslation
      }));
    } catch (e) {}
  }

  function onSelectionMouseUp(e) {
    if (!selectionEnabled) return;
    if (e && e.target && e.target.closest && e.target.closest('#wry-translation-popup')) return;
    window.setTimeout(() => {
      if (!selectionEnabled) return;
      const selection = window.getSelection();
      const selectedText = selection ? selection.toString().trim() : '';
      if (!selectedText || !CHINESE_RE.test(selectedText)) return;

      const now = Date.now();
      if (selectedText === lastShownSelection.text && now - lastShownSelection.at < 350) return;
      lastShownSelection = { text: selectedText, at: now };

      const cx = e && typeof e.clientX === 'number' ? e.clientX : (window.innerWidth || 300) / 2;
      const cy = e && typeof e.clientY === 'number' ? e.clientY : (window.innerHeight || 300) / 2;
      let position = { x: cx, y: cy + 12 };
      if (selection && selection.rangeCount > 0) {
        const rect = selection.getRangeAt(0).getBoundingClientRect();
        if (rect.width > 0 || rect.height > 0) {
          position = { x: rect.left + rect.width / 2, y: rect.bottom + 12 };
        }
      }
      showTranslationPopup(selectedText, position);
    }, 50);
  }

  function onSelectionKeyUp(e) {
    if (!selectionEnabled) return;
    const t = e && e.target;
    if (t && t.closest && t.closest('input, textarea, [contenteditable="true"]')) return;
    const k = (e && e.key) || '';
    const selectAll = (k === 'a' || k === 'A') && (e.ctrlKey || e.metaKey);
    if (k === 'Shift' || selectAll) {
      onSelectionMouseUp({ clientX: (window.innerWidth || 300) / 2, clientY: (window.innerHeight || 300) / 2, target: document.body });
    }
  }

  function bindSelectionListeners() {
    document.addEventListener('mouseup', onSelectionMouseUp);
    document.addEventListener('touchend', onSelectionMouseUp, { passive: true });
    document.addEventListener('keyup', onSelectionKeyUp);
  }

  function unbindSelectionListeners() {
    document.removeEventListener('mouseup', onSelectionMouseUp);
    document.removeEventListener('touchend', onSelectionMouseUp);
    document.removeEventListener('keyup', onSelectionKeyUp);
  }

  let popupPlace = null;
  let popupResizeObserver = null;

  function placeTranslationPopup(popup, anchor) {
    if (!popup || !popup.isConnected) return;
    const MARGIN = 12;
    const vw = window.innerWidth || document.documentElement.clientWidth || 300;
    const vh = window.innerHeight || document.documentElement.clientHeight || 300;
    popup.style.maxWidth = Math.max(0, vw - MARGIN * 2) + 'px';
    popup.style.maxHeight = Math.max(0, vh - MARGIN * 2) + 'px';
    const rect = popup.getBoundingClientRect();
    let left = anchor.x - rect.width / 2;
    let top = anchor.y;
    // Prefer below the selection; if there is no room, place above it.
    if (top + rect.height > vh - MARGIN) top = anchor.y - rect.height - 24;
    // Clamp both axes so the whole box (including padding) stays in the viewport.
    left = Math.min(Math.max(MARGIN, left), Math.max(MARGIN, vw - rect.width - MARGIN));
    top = Math.min(Math.max(MARGIN, top), Math.max(MARGIN, vh - rect.height - MARGIN));
    popup.style.left = Math.round(left) + 'px';
    popup.style.top = Math.round(top) + 'px';
  }

  function applyPopupSectionState(popup) {
    if (!popup) return;
    const pyBtn = popup.querySelector('[data-wry-subtoggle="pinyin"]');
    const trBtn = popup.querySelector('[data-wry-subtoggle="translation"]');
    if (pyBtn) {
      pyBtn.textContent = 'Pinyin ' + (popupShowPinyin ? 'ON' : 'OFF');
      pyBtn.setAttribute('aria-pressed', popupShowPinyin ? 'true' : 'false');
    }
    if (trBtn) {
      trBtn.textContent = 'Translation ' + (popupShowTranslation ? 'ON' : 'OFF');
      trBtn.setAttribute('aria-pressed', popupShowTranslation ? 'true' : 'false');
    }
    const pySec = popup.querySelector('[data-wry-section="pinyin"]');
    const trSec = popup.querySelector('[data-wry-section="translation"]');
    if (pySec) pySec.classList.toggle('wry-section-hidden', !popupShowPinyin);
    if (trSec) trSec.classList.toggle('wry-section-hidden', !popupShowTranslation);
  }

  let popupTranslationToken = 0;
  function loadPopupTranslation(popup, text) {
    if (!popup || !popupShowTranslation) return;
    const el = popup.querySelector('.wry-translation');
    if (!el) return;
    const token = ++popupTranslationToken;
    el.textContent = 'Translating...';
    getTranslation(text).then((t) => {
      if (token !== popupTranslationToken) return;
      const live = document.getElementById('wry-translation-popup');
      if (!live) return;
      const target = live.querySelector('.wry-translation');
      if (target) target.textContent = t || '';
      if (popupPlace) popupPlace();
    });
  }

  function showTranslationPopup(text, position) {
    hideTranslationPopup();
    if (!CHINESE_RE.test(text)) return;

    const pinyinLine = A.buildPinyinLine(text);
    const speakText = A.chineseOnly(text);

    const popup = document.createElement('div');
    popup.id = 'wry-translation-popup';
    popup.innerHTML =
      '<div class="wry-header">' +
      '<div class="wry-header-actions" role="group" aria-label="Popup controls">' +
      '<button type="button" class="wry-tts" title="Pronounce the Chinese text (browser TTS)">🔊 Read aloud</button>' +
      '<button type="button" class="wry-subtoggle" data-wry-subtoggle="pinyin" aria-pressed="true">Pinyin ON</button>' +
      '<button type="button" class="wry-subtoggle" data-wry-subtoggle="translation" aria-pressed="true">Translation ON</button>' +
      '</div>' +
      '<button type="button" class="wry-close" title="Close">&times;</button>' +
      '</div>' +
      '<div class="wry-label">Chinese</div>' +
      '<div class="wry-chinese"></div>' +
      '<div data-wry-section="pinyin">' +
      '<div class="wry-label">Pinyin</div>' +
      '<div class="wry-pinyin"></div>' +
      '</div>' +
      '<div data-wry-section="translation">' +
      '<div class="wry-label">Translation</div>' +
      '<div class="wry-translation"></div>' +
      '</div>';

    popup.querySelector('.wry-chinese').innerHTML = A.buildChineseHtml(text);
    popup.querySelector('.wry-pinyin').innerHTML = pinyinLine;
    popup.querySelector('.wry-translation').textContent = '';

    const ttsBtn = popup.querySelector('.wry-tts');
    ttsBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (ttsSpeaking) {
        stopTtsForPopup();
        ttsBtn.textContent = '🔊 Read aloud';
        ttsBtn.classList.remove('wry-tts-playing');
        return;
      }
      ttsBtn.textContent = '⏹ Stop';
      ttsBtn.classList.add('wry-tts-playing');
      speakZhText(speakText).then((ok) => {
        ttsBtn.textContent = '🔊 Read aloud';
        ttsBtn.classList.remove('wry-tts-playing');
      });
    });

    document.body.appendChild(popup);

    popupPlace = () => placeTranslationPopup(popup, position);
    applyPopupSectionState(popup);
    popupPlace();
    window.addEventListener('resize', popupPlace);
    if (window.ResizeObserver) {
      try {
        popupResizeObserver = new ResizeObserver(popupPlace);
        popupResizeObserver.observe(popup);
      } catch (e) { popupResizeObserver = null; }
    }

    const pyToggle = popup.querySelector('[data-wry-subtoggle="pinyin"]');
    const trToggle = popup.querySelector('[data-wry-subtoggle="translation"]');
    if (pyToggle) pyToggle.addEventListener('click', (ev) => {
      ev.stopPropagation();
      popupShowPinyin = !popupShowPinyin;
      savePopupPrefs();
      applyPopupSectionState(popup);
      if (popupPlace) popupPlace();
    });
    if (trToggle) trToggle.addEventListener('click', (ev) => {
      ev.stopPropagation();
      popupShowTranslation = !popupShowTranslation;
      savePopupPrefs();
      applyPopupSectionState(popup);
      if (popupShowTranslation) loadPopupTranslation(popup, text);
      if (popupPlace) popupPlace();
    });

    popup.querySelector('.wry-close').addEventListener('click', hideTranslationPopup);
    window.setTimeout(() => {
      document.addEventListener('click', (ev) => {
        if (!document.getElementById('wry-translation-popup')) return;
        if (!ev.target.closest('#wry-translation-popup')) hideTranslationPopup();
      }, { once: true });
    }, 0);
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') hideTranslationPopup();
    }, { once: true });

    if (popupShowTranslation) loadPopupTranslation(popup, text);
  }

  function hideTranslationPopup() {
    popupTranslationToken++;
    stopTtsForPopup();
    if (popupPlace) { window.removeEventListener('resize', popupPlace); popupPlace = null; }
    if (popupResizeObserver) { try { popupResizeObserver.disconnect(); } catch (e) {} popupResizeObserver = null; }
    const existing = document.getElementById('wry-translation-popup');
    if (existing) existing.remove();
  }

  // --- read-aloud (browser Web Speech API, Chinese voice) ---------------------
  let ttsSpeaking = false;
  let currentUtterance = null;

  function stopTtsForPopup() {
    ttsSpeaking = false;
    if (currentUtterance) { currentUtterance = null; }
    try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) {}
  }

  function speakZh(text, onBoundary, onEnd) {
    try {
      if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
        if (onEnd) onEnd(false);
        return null;
      }
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'zh-CN';
      u.rate = 0.9;
      try {
        const voices = window.speechSynthesis.getVoices();
        const zhVoice = voices.find((v) => /^zh([-_]|$)/i.test(v.lang || ''));
        if (zhVoice) u.voice = zhVoice;
      } catch (e2) {}
      if (onBoundary) u.onboundary = onBoundary;
      if (onEnd) { u.onend = () => onEnd(true); u.onerror = () => onEnd(false); }
      window.speechSynthesis.speak(u);
      return u;
    } catch (e) {
      if (onEnd) onEnd(false);
      return null;
    }
  }

  function speakZhText(text) {
    return new Promise((resolve) => {
      stopTtsForPopup();
      ttsSpeaking = true;
      const u = speakZh(text, null, (ok) => {
        ttsSpeaking = false;
        resolve(!!ok);
      });
      if (!u) { ttsSpeaking = false; resolve(false); }
    });
  }

  function removeStandaloneHsk() {
    // Remove whole-run wrappers first so the original text node structure is
    // restored, then handle any legacy per-character spans.
    document.querySelectorAll('.wry-hsk-run, wry-hsk.wry-hsk-run').forEach((run) => {
      const parent = run.parentNode;
      if (!parent) return;
      parent.replaceChild(document.createTextNode(run.textContent || ''), run);
    });
    document.querySelectorAll('.wry-hsk-span').forEach((span) => {
      const parent = span.parentNode;
      if (!parent) return;
      parent.insertBefore(document.createTextNode(span.textContent), span);
      parent.removeChild(span);
    });
    if (document.body) document.body.normalize();
  }

  // --- whole-page read-aloud (reads every annotated sentence) ----------------
  const pageTts = {
    active: false, paused: false, gen: 0, items: [], index: 0,
    timer: null, boundarySeen: false, startTime: 0
  };

  function collectPageSentences() {
    pageTts.items = [];
    document.querySelectorAll('.zh-sentence').forEach((wrapper) => {
      const blocks = Array.prototype.slice.call(wrapper.querySelectorAll('.zh-char-block'));
      if (!blocks.length) return;
      const zh = A.chineseOnly(blocks.map((b) => {
        const c = b.querySelector('.zh-char');
        return c ? c.textContent : '';
      }).join(''));
      if (zh) pageTts.items.push({ blocks, zh });
    });
  }

  function highlightIdx(blocks, idx) {
    blocks.forEach((b, i) => b.classList.toggle('wry-tts-active', i === idx));
  }
  function clearHighlight(blocks) {
    blocks.forEach((b) => b.classList.remove('wry-tts-active'));
  }

  function stopPageReader(keepItems) {
    pageTts.active = false;
    pageTts.paused = false;
    pageTts.gen++;
    if (pageTts.timer) { clearInterval(pageTts.timer); pageTts.timer = null; }
    try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) {}
    document.querySelectorAll('.zh-char-block.wry-tts-active').forEach((b) => b.classList.remove('wry-tts-active'));
    if (!keepItems) pageTts.items = [];
    syncTtsButtons();
  }

  function readPageSentence(index) {
    if (!pageTts.active) return;
    if (index >= pageTts.items.length) {
      stopPageReader(true);
      setStatus('Reading finished.');
      return;
    }
    pageTts.index = index;
    if (pageTts.timer) { clearInterval(pageTts.timer); pageTts.timer = null; }
    const item = pageTts.items[index];
    clearHighlight(item.blocks);
    const gen = ++pageTts.gen;
    pageTts.boundarySeen = false;
    pageTts.startTime = Date.now();
    highlightIdx(item.blocks, 0);

    speakZh(item.zh,
      (e) => {
        if (pageTts.gen !== gen || !pageTts.active || pageTts.paused) return;
        pageTts.boundarySeen = true;
        const hanzi = (item.zh.substring(0, e.charIndex || 0).match(/[\u4e00-\u9fff]/g) || []).length;
        highlightIdx(item.blocks, Math.min(item.blocks.length - 1, hanzi));
      },
      () => {
        if (pageTts.gen !== gen || !pageTts.active) return;
        readPageSentence(index + 1);
      }
    );

    // Coarse fallback while the TTS engine doesn't fire boundary events.
    const estimatedMs = Math.max(1200, item.zh.length * 260);
    pageTts.timer = setInterval(() => {
      if (pageTts.gen !== gen || !pageTts.active || pageTts.paused) return;
      if (pageTts.boundarySeen || !window.speechSynthesis || !window.speechSynthesis.speaking) return;
      const progress = Math.min(1, (Date.now() - pageTts.startTime) / estimatedMs);
      highlightIdx(item.blocks, Math.min(item.blocks.length - 1, Math.floor(progress * item.blocks.length)));
    }, 200);
  }

  function startPageReader() {
    stopPageReader(true);
    collectPageSentences();
    if (!pageTts.items.length) {
      setStatus('No annotated sentences to read.');
      return;
    }
    pageTts.active = true;
    pageTts.paused = false;
    readPageSentence(0);
    setStatus('Reading page aloud…');
  }

  function togglePageReader() {
    if (pageTts.active && !pageTts.paused) {
      pageTts.paused = true;
      try { window.speechSynthesis && window.speechSynthesis.pause(); } catch (e) {}
    } else if (pageTts.active && pageTts.paused) {
      pageTts.paused = false;
      try { window.speechSynthesis && window.speechSynthesis.resume(); } catch (e) {}
    } else {
      startPageReader();
    }
    syncTtsButtons();
  }

  function syncTtsButtons() {
    if (!panel) return;
    const play = panel.querySelector('#wrypgPlay');
    const stop = panel.querySelector('#wrypgStop');
    if (!play) return;
    const playing = pageTts.active && !pageTts.paused;
    play.textContent = playing ? '⏸' : '▶';
    play.title = playing ? 'Pause' : 'Play';
    stop.disabled = !pageTts.active;
    play.classList.toggle('playing', playing);
  }

  // --- floating panel ---------------------------------------------------------
  let panel = null;
  // When the hosting app drives everything through its own header toggles
  // (settings.panel === false), the floating panel is not injected into the
  // fetched page — the page is still auto-annotated, just without the popup.
  let panelSuppressed = false;

  function setStatus(msg) {
    if (!panel) return;
    const s = panel.querySelector('.wry-panel-status');
    if (s) s.textContent = msg;
    if (msg) window.setTimeout(() => { if (s && s.textContent === msg) s.textContent = ''; }, 5000);
  }

  function buildPanel() {
    if (panel) return panel;
    const langs = LANGS.map(([v, label]) => '<option value="' + v + '">' + label + '</option>').join('');
    const legend = Array.from({ length: 9 }, (_, i) => {
      const lv = i + 1;
      return '<button type="button" class="hsk-color hsk-lv' + lv + '" data-level="' + lv + '" title="HSK ' + lv + ' — click to toggle">' + lv + '</button>';
    }).join('');

    panel = document.createElement('div');
    panel.id = 'wry-page-panel';
    panel.innerHTML =
      '<div class="wry-panel-head">' +
        '<span class="wry-panel-title">网软音 · Wangruanyin</span>' +
        '<span class="wry-panel-head-btns">' +
          '<button type="button" id="wrypgReset" class="wry-panel-btn" title="Forget this website&#39;s saved toggles and use the bookmark defaults">Reset</button>' +
          '<button type="button" class="wry-panel-close" title="Close and restore the page">&times;</button>' +
        '</span>' +
      '</div>' +
      '<label class="wry-panel-row"><span>Pinyin annotations</span><span class="wry-switch"><input type="checkbox" id="wrypgPinyin"><span class="wry-slider"></span></span></label>' +
      '<label class="wry-panel-row"><span>Sentence translation</span><span class="wry-switch"><input type="checkbox" id="wrypgTrans"><span class="wry-slider"></span></span></label>' +
      '<label class="wry-panel-row"><span>Translate selection</span><span class="wry-switch"><input type="checkbox" id="wrypgSel"><span class="wry-slider"></span></span></label>' +
      '<div class="wry-panel-row"><span>Language</span><select id="wrypgLang">' + langs + '</select></div>' +
      '<div class="wry-panel-row"><span>HSK version</span><span class="wry-panel-hsk" id="wrypgHskWrap">' +
        '<label><input type="radio" name="wrypgHsk" value="off"><span>Off</span></label>' +
        '<label><input type="radio" name="wrypgHsk" value="hsk2"><span>2.0</span></label>' +
        '<label><input type="radio" name="wrypgHsk" value="hsk3"><span>3.0</span></label>' +
      '</span></div>' +
      '<div class="wry-panel-legend" id="wrypgLegend">' + legend + '</div>' +
      '<div class="wry-panel-row"><span>Read page aloud</span><span class="wry-panel-tts">' +
        '<button type="button" id="wrypgPlay" class="wry-panel-btn">▶</button>' +
        '<button type="button" id="wrypgStop" class="wry-panel-btn" disabled>⏹</button>' +
      '</span></div>' +
      '<div class="wry-panel-status"></div>';

    (document.body || document.documentElement).appendChild(panel);
    return panel;
  }

  function byId(id) { return panel ? panel.querySelector('#' + id) : null; }

  function updateLegend() {
    if (!panel) return;
    const maxLevel = hskMode === 'hsk3' ? 9 : (hskMode === 'hsk2' ? 6 : 0);
    panel.querySelectorAll('#wrypgLegend .hsk-color').forEach((sw) => {
      const lv = parseInt(sw.getAttribute('data-level'), 10);
      const visible = lv >= 1 && lv <= maxLevel;
      sw.hidden = !visible;
      sw.style.display = visible ? '' : 'none';
      if (visible) sw.classList.toggle('off', hskDisabledLevels.indexOf(lv) !== -1);
    });
  }

  function syncPanel() {
    const pPin = byId('wrypgPinyin');
    const pTrans = byId('wrypgTrans');
    const pSel = byId('wrypgSel');
    const pLang = byId('wrypgLang');
    if (pPin) pPin.checked = isEnabled;
    if (pTrans) pTrans.checked = settings.translation === true;
    if (pSel) pSel.checked = selectionEnabled;
    if (pLang) pLang.value = targetLang;
    const wrap = panel && panel.querySelector('#wrypgHskWrap');
    if (wrap) {
      wrap.querySelectorAll('input').forEach((r) => { r.checked = (r.value === hskMode); });
    }
    updateLegend();
    syncTtsButtons();
  }
// --- panel wiring ------------------------------------------------------------
  function wirePanel() {
    if (panel && panel.__wryWired) return;
    if (panel) panel.__wryWired = true;
    const pPin = byId('wrypgPinyin');
    const pTrans = byId('wrypgTrans');
    const pSel = byId('wrypgSel');
    const pLang = byId('wrypgLang');

    pPin.addEventListener('change', () => {
      isEnabled = pPin.checked;
      settings.pinyin = isEnabled;
      rebuildAnnotation();
      setStatus(isEnabled ? 'Pinyin annotations on.' : 'Pinyin annotations off.');
      saveSettings();
    });

    pTrans.addEventListener('change', () => {
      settings.translation = pTrans.checked;
      rebuildAnnotation();
      saveSettings();
    });

    pSel.addEventListener('change', () => {
      selectionEnabled = pSel.checked;
      settings.selection = selectionEnabled;
      if (selectionEnabled) {
        bindSelectionListeners();
        setStatus('Translate selection — select Chinese text on the page.');
      } else {
        unbindSelectionListeners();
        hideTranslationPopup();
      }
      if (hskMode !== 'off' && !isEnabled && settings.translation !== true) rebuildAnnotation();
      saveSettings();
    });

    pLang.addEventListener('change', () => {
      targetLang = pLang.value || 'en';
      settings.lang = targetLang;
      transLang = null;
      for (const k in transCache) delete transCache[k];
      rebuildAnnotation();
      saveSettings();
    });

    panel.querySelectorAll('#wrypgHskWrap input').forEach((r) => {
      r.addEventListener('change', () => {
        if (!r.checked) return;
        hskMode = r.value;
        settings.hsk = hskMode;
        setHskState();
        updateLegend();
        rebuildAnnotation();
        if (hskHighlight) { removeStandaloneHsk(); applyStandaloneHsk(); }
        setStatus({ off: 'HSK colouring Off', hsk2: 'HSK 2.0 colours', hsk3: 'HSK 3.0 colours' }[hskMode] || hskMode);
        saveSettings();
      });
    });

    panel.querySelectorAll('#wrypgLegend .hsk-color').forEach((sw) => {
      sw.addEventListener('click', () => {
        const lv = parseInt(sw.getAttribute('data-level'), 10);
        if (!lv || hskMode === 'off') return;
        const idx = hskDisabledLevels.indexOf(lv);
        if (idx === -1) hskDisabledLevels.push(lv); else hskDisabledLevels.splice(idx, 1);
        hskDisabledLevels.sort((a, b) => a - b);
        settings.disabled = hskDisabledLevels.slice();
        setHskState();
        updateLegend();
        rebuildAnnotation();
        if (hskHighlight) { removeStandaloneHsk(); applyStandaloneHsk(); }
        saveSettings();
      });
    });

    byId('wrypgPlay').addEventListener('click', togglePageReader);
    byId('wrypgStop').addEventListener('click', () => stopPageReader(false));

    // Reset: forget this site's saved toggles and re-apply the bookmark defaults.
    const resetBtn = byId('wrypgReset');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        try { window.localStorage.removeItem(siteKey()); } catch (e) {}
        applySettings(defaultSettings || settings);
        syncPanel();
        rebuildAnnotation();
        if (hskHighlight && hskMode !== 'off') { removeStandaloneHsk(); applyStandaloneHsk(); }
        setStatus('Reset to the bookmark defaults.');
      });
    }

    panel.querySelector('.wry-panel-close').addEventListener('click', hidePanel);
  }

  // --- init / cleanup / public API ---------------------------------------------
  function applySettings(s) {
    if (!s) s = {};
    settings = Object.assign(settings, s);
    isEnabled = settings.pinyin === true;
    settings.translation = settings.translation === true;
    selectionEnabled = settings.selection === true;
    targetLang = settings.lang || 'en';
    hskMode = ['off', 'hsk2', 'hsk3'].indexOf(settings.hsk) !== -1 ? settings.hsk : 'off';
    hskDisabledLevels = Array.isArray(settings.disabled)
      ? settings.disabled.filter((n) => typeof n === 'number' && n >= 1 && n <= 9)
      : [];
    hskHighlight = settings.hskHighlight === true;
    // Only flip suppression when the host explicitly asked for it — saved
    // per-site toggles (no panel key) must not silently re-enable the popup.
    if (typeof s.panel === 'boolean') panelSuppressed = s.panel === false;
    setHskState();
  }

  function cleanup() {
    stopPageReader(false);
    stopTtsForPopup();
    hideTranslationPopup();
    removeAnnotations();
    removeStandaloneHsk();
    unbindSelectionListeners();
    if (panel) { panel.remove(); panel = null; }
    removeReopenButton();
  }

  let bootStarted = false;
  function init(s) {
    defaultSettings = Object.assign(
      { pinyin: false, translation: false, selection: true, lang: 'en', hsk: 'off', disabled: [], hskHighlight: false },
      s || {}
    );
    applySettings(defaultSettings);
    const saved = loadSavedSettings();
    if (saved) applySettings(saved); // per-site toggles win over the bookmark defaults
    panelSuppressed = defaultSettings.panel === false; // the host hides the popup

    // The inline bootstrap AND the host both post wryBoot — make init idempotent
    // so the page is never annotated / translated twice.
    if (bootStarted) {
      // If the panel was closed, re-opening the bookmark must bring it back.
      if (!panelSuppressed) showPanel();
      if (!isPageProcessed && shouldProcessPage()) processPage();
      return;
    }
    bootStarted = true;

    if (!panelSuppressed) {
      buildPanel();
      wirePanel();
      syncPanel();
    }
    if (selectionEnabled) bindSelectionListeners();
    if (hskHighlight && hskMode !== 'off') applyStandaloneHsk();
    if (shouldProcessPage()) processPage();
    if (!panelSuppressed) setStatus('网软音 ready — use the toggles above.');
  }

  // Shows the floating panel (rebuilding it if it was closed), so the toggles
  // are always one click away. Also exposed as WryPageRunner.showPanel.
  function showPanel() {
    if (panelSuppressed) return;
    removeReopenButton();
    if (panel) { syncPanel(); return; }
    buildPanel();
    wirePanel();
    syncPanel();
  }

  function hidePanel() {
    if (panel) { panel.remove(); panel = null; }
    showReopenButton();
  }

  let reopenBtn = null;
  function showReopenButton() {
    if (reopenBtn || panel) return;
    reopenBtn = document.createElement('button');
    reopenBtn.id = 'wry-reopen';
    reopenBtn.className = 'wry-reopen-btn';
    reopenBtn.textContent = '网软音';
    reopenBtn.title = 'Re-open the 网软音 panel';
    reopenBtn.addEventListener('click', showPanel);
    (document.body || document.documentElement).appendChild(reopenBtn);
  }
  function removeReopenButton() {
    if (reopenBtn) { reopenBtn.remove(); reopenBtn = null; }
  }

  // Live re-annotation driven by the host page's header toggles (the website
  // viewer): apply the new settings, drop the old annotations and rebuild
  // cleanly — exactly like the panel toggles — so changing a header switch
  // re-annotates the open page instantly.
  function setSettings(s) {
    applySettings(s || defaultSettings || settings);
    removeAnnotations();
    removeStandaloneHsk();
    if (!panelSuppressed) syncPanel();
    if (selectionEnabled) bindSelectionListeners();
    else unbindSelectionListeners();
    if (hskHighlight && hskMode !== 'off') applyStandaloneHsk();
    if (shouldProcessPage()) processPage();
    if (!panelSuppressed) setStatus('网软音 settings updated.');
  }

  window.WryPageRunner = { init, cleanup, applySettings, setSettings, showPanel, hidePanel, supportsIndependentTranslation: true };

  // Safety boot: the hosting page (parent) may postMessage us after load to
  // re-apply settings if our inline bootstrap somehow lost the race, and to
  // re-annotate live when the app's header toggles change.
  if (window.addEventListener) {
    window.addEventListener('message', (ev) => {
      const d = ev.data;
      if (d && window.WryPageRunner) {
        if (d.t === 'wryBoot') {
          window.WryPageRunner.init(d.s || window.__WRY_PAGE_SETTINGS__ || undefined);
        } else if (d.t === 'wrySettings') {
          window.WryPageRunner.setSettings(d.s || {});
        }
      }
    }, false);
  }
})();