(() => {
  const AD_DOMAIN_PATTERN = /(doubleclick|googlesyndication|googleadservices|adservice|taboola|outbrain|mgid|revcontent|criteo|adnxs|rubiconproject|pubmatic|openx|amazon-adsystem|facebook\.com\/tr|connect\.facebook|analytics|googletagmanager|hotjar|scorecardresearch|quantserve|zedo|popads|propellerads)/i;

  const NOISE_CLASS_ID_PATTERN = /(^|[\s_-])(ad|ads|adv|advert|advertisement|adbox|adunit|adslot|ad-container|banner|sponsor|sponsored|promo|promoted|taboola|outbrain|mgid|popup|modal|overlay|cookie|consent|gdpr|newsletter|subscribe|subscription|paywall|social|share|sharing|bookmark|related|recommended|more-stories|read-more|comment|comments|disqus|sidebar|side-bar|widget|sticky|floating|fixed-bar|topbar|bottom-bar|toolbar|breadcrumb|pagination|pager|author-bio|tags-list|tag-cloud|video-player|jwplayer|brightcove|outstream|teads|dfp|gpt-ad|commercial)($|[\s_-])/i;

  // Recommendation/native-ad widgets (Taboola, Outbrain...) use non-word class names like "trc_rbox" or "videoCube".
  const AD_WIDGET_PATTERN = /(taboola|outbrain|trc_|trc-|videocube|ob-widget|ob-dynamic|zergnet|revcontent|mgid|dianomi|adsbygoogle|google_ads|div-gpt-ad|native-ad|nativead)/i;

  // Short labels that mark a sponsored teaser; the small block around them is removed.
  const SPONSORED_LABEL_PATTERN = /^(undo|sponsored|promoted|advertisement|ad|ads|ממומן|ממומנת|פרסומת|תוכן ממומן|בשיתוף|קידום מכירות)$/i;

  const HARD_REMOVE_SELECTORS = [
    'script', 'style', 'noscript', 'iframe', 'object', 'embed', 'applet',
    'ins', 'aside', 'nav', 'footer', 'form', 'button', 'input', 'select',
    'textarea', 'video', 'audio', 'canvas', 'dialog',
    '[aria-hidden="true"]',
    '[role="banner"]', '[role="navigation"]', '[role="complementary"]',
    '[role="contentinfo"]', '[role="dialog"]', '[role="alertdialog"]'
  ].join(',');

  function isDarkBackground(styleStr) {
    if (!styleStr) return false;
    const s = styleStr.toLowerCase();
    return /background(-color)?\s*:\s*(#000|#000000|#111|#111111|#09090b|#0f172a|black|rgb\(\s*[0-2]?\d\s*,\s*[0-2]?\d\s*,\s*[0-2]?\d\s*\))/.test(s);
  }

  function detectDirection(text) {
    const rtlChars = (text.match(/[\u0590-\u05FF\u0600-\u06FF]/g) || []).length;
    const ltrChars = (text.match(/[A-Za-z]/g) || []).length;
    return rtlChars >= ltrChars * 0.25 ? 'rtl' : 'ltr';
  }

  function toAbsoluteUrl(rawUrl) {
    if (!rawUrl) return '';
    try {
      return new URL(rawUrl, window.location.href).href;
    } catch {
      return '';
    }
  }

  // Talkbacks are often <article> elements too (e.g. ynet "ArticleComment2026"), so they must never be picked as the main content.
  const COMMENT_PATTERN = /(comment(?!ary)|talkback|disqus)/i;

  function isInsideComments(el, stop) {
    for (let e = el; e && e !== stop; e = e.parentElement) {
      const meta = `${e.id || ''} ${typeof e.className === 'string' ? e.className : ''}`;
      if (COMMENT_PATTERN.test(meta)) return true;
    }
    return false;
  }

  function pickMainRoot(clonedBody) {
    const preferred = [
      'article',
      'main',
      '[role="main"]',
      '.article-body',
      '.article-content',
      '.post-content',
      '.entry-content',
      '.story-body',
      '#article-body',
      '#content'
    ];

    for (const sel of preferred) {
      const candidates = Array.from(clonedBody.querySelectorAll(sel));
      let best = null;
      let bestLen = 0;
      for (const el of candidates) {
        if (isInsideComments(el, clonedBody)) continue;
        const len = (el.textContent || '').trim().length;
        if (len > bestLen) {
          bestLen = len;
          best = el;
        }
      }
      if (best && bestLen >= 250) {
        return best;
      }
    }

    // Score divs/sections by paragraph text density
    let bestEl = clonedBody;
    let bestScore = 0;
    const containers = clonedBody.querySelectorAll('div, section');
    for (const el of containers) {
      if (isInsideComments(el, clonedBody)) continue;
      const paragraphs = el.querySelectorAll('p');
      if (paragraphs.length < 2) continue;
      let pLen = 0;
      paragraphs.forEach((p) => { pLen += (p.textContent || '').trim().length; });
      const links = el.querySelectorAll('a');
      let linkLen = 0;
      links.forEach((a) => { linkLen += (a.textContent || '').trim().length; });
      const linkRatio = pLen > 0 ? linkLen / pLen : 1;
      const score = pLen * (1 - Math.min(linkRatio, 0.85));
      if (score > bestScore && pLen >= 250) {
        bestScore = score;
        bestEl = el;
      }
    }
    return bestEl;
  }

  window.__roobiDocManagerClean = function (options) {
    const opts = {
      stripLinks: true,
      includeImages: true,
      ...options
    };

    const clone = document.body.cloneNode(true);
    let removedCount = 0;

    // 1. Remove hard non-content elements
    clone.querySelectorAll(HARD_REMOVE_SELECTORS).forEach((el) => {
      el.remove();
      removedCount++;
    });

    // 2. Remove ad/clutter/popup elements by class/id/data attributes
    const allEls = Array.from(clone.querySelectorAll('*'));
    for (const el of allEls) {
      if (!clone.contains(el)) continue;
      const tag = el.tagName.toLowerCase();
      if (tag === 'body' || tag === 'html') continue;

      const meta = `${el.id || ''} ${typeof el.className === 'string' ? el.className : ''} ${el.getAttribute('data-testid') || ''} ${el.getAttribute('aria-label') || ''}`;
      const idClass = `${el.id || ''} ${typeof el.className === 'string' ? el.className : ''}`;
      if (AD_WIDGET_PATTERN.test(idClass)) {
        el.remove();
        removedCount++;
        continue;
      }
      if (NOISE_CLASS_ID_PATTERN.test(meta)) {
        const textLen = (el.textContent || '').trim().length;
        // Avoid removing the whole article wrapper if it accidentally matches a broad word
        if (textLen < 900 || /(taboola|outbrain|adunit|adslot|advert|cookie|consent|popup|newsletter|paywall)/i.test(meta)) {
          el.remove();
          removedCount++;
          continue;
        }
      }

      // Remove dark/black empty placeholder boxes
      const styleAttr = el.getAttribute('style') || '';
      if (isDarkBackground(styleAttr) && (el.textContent || '').trim().length < 40) {
        el.remove();
        removedCount++;
        continue;
      }

      // Remove hidden inline-styled nodes
      if (/display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0(?![.\d])/i.test(styleAttr)) {
        el.remove();
        removedCount++;
        continue;
      }
    }

    // 2b. Remove sponsored teasers identified by their label text ("ממומן", "Undo"...)
    const labelWalker = document.createTreeWalker(clone, NodeFilter.SHOW_TEXT);
    const labelNodes = [];
    let textNode;
    while ((textNode = labelWalker.nextNode())) {
      if (SPONSORED_LABEL_PATTERN.test(textNode.textContent.replace(/\s+/g, ' ').trim())) labelNodes.push(textNode);
    }
    labelNodes.forEach((node) => {
      let block = node.parentElement;
      if (!block || !clone.contains(block)) return;
      while (
        block.parentElement &&
        block.parentElement !== clone &&
        (block.parentElement.textContent || '').replace(/\s+/g, ' ').trim().length < 220
      ) {
        block = block.parentElement;
      }
      block.remove();
      removedCount++;
    });

    // 3. Pick main content container
    const root = pickMainRoot(clone);

    // 4. Clean images (resolve URLs, remove trackers/ads/tiny icons)
    root.querySelectorAll('img, picture, source, svg').forEach((node) => {
      const tag = node.tagName.toLowerCase();
      if (tag === 'svg') {
        node.remove();
        removedCount++;
        return;
      }
      if (tag === 'source') {
        node.remove();
        return;
      }
      if (tag === 'img') {
        if (!opts.includeImages) {
          node.remove();
          return;
        }
        const rawSrc = node.getAttribute('src') || node.getAttribute('data-src') || node.getAttribute('data-lazy-src') || '';
        const absSrc = toAbsoluteUrl(rawSrc);
        const w = parseInt(node.getAttribute('width') || '0', 10);
        const h = parseInt(node.getAttribute('height') || '0', 10);
        if (
          !absSrc ||
          absSrc.startsWith('data:image/svg') ||
          AD_DOMAIN_PATTERN.test(absSrc) ||
          (w > 0 && w < 50) ||
          (h > 0 && h < 50)
        ) {
          node.remove();
          removedCount++;
          return;
        }
        node.setAttribute('src', absSrc);
        node.removeAttribute('srcset');
        node.removeAttribute('sizes');
        node.removeAttribute('loading');
        node.removeAttribute('style');
        node.removeAttribute('width');
        node.removeAttribute('height');
      }
    });

    // 5. Handle links (strip clutter links to plain text when enabled)
    root.querySelectorAll('a').forEach((a) => {
      const href = a.getAttribute('href') || '';
      const text = (a.textContent || '').trim();
      if (AD_DOMAIN_PATTERN.test(href) || !text) {
        a.remove();
        removedCount++;
        return;
      }
      if (opts.stripLinks) {
        const span = document.createElement('span');
        span.textContent = a.textContent;
        a.replaceWith(span);
      } else {
        a.setAttribute('href', toAbsoluteUrl(href));
        a.setAttribute('target', '_blank');
        a.setAttribute('rel', 'noopener noreferrer');
      }
    });

    // 6. Strip inline styles/classes that break A4 layout and prune empty blocks
    root.querySelectorAll('*').forEach((el) => {
      el.removeAttribute('style');
      el.removeAttribute('class');
      el.removeAttribute('id');
      el.removeAttribute('onclick');
      el.removeAttribute('onload');
      el.removeAttribute('contenteditable');
      el.removeAttribute('spellcheck');
      el.removeAttribute('tabindex');
      el.removeAttribute('draggable');
    });

    for (let pass = 0; pass < 2; pass++) {
      root.querySelectorAll('div, p, section, figure, span, li, ul, ol').forEach((el) => {
        const hasImg = el.querySelector('img') !== null;
        const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
        if (!hasImg && text.length === 0) {
          el.remove();
        }
      });
    }

    const h1 = document.querySelector('h1');
    const title = (h1 && h1.textContent.trim().length > 4 ? h1.textContent.trim() : document.title || 'מסמך ללא כותרת').trim();
    const plainText = (root.textContent || '').replace(/\s+/g, ' ').trim();
    const words = plainText ? plainText.split(' ').length : 0;
    const dir = detectDirection(title + ' ' + plainText.slice(0, 600));

    const now = new Date();
    const dateStr = now.toLocaleDateString('he-IL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });

    return {
      title,
      sourceUrl: window.location.href,
      domain: window.location.hostname.replace(/^www\./, ''),
      dir,
      cleanedHtml: root.innerHTML,
      removedCount,
      wordCount: words,
      dateStr
    };
  };
})();
