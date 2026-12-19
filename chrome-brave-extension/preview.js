const a4Page = document.getElementById('a4Page');
const copyrightBar = document.getElementById('copyrightBar');
const docTitle = document.getElementById('docTitle');
const docMeta = document.getElementById('docMeta');
const docBody = document.getElementById('docBody');
const statsPill = document.getElementById('statsPill');
const btnRemoveSelected = document.getElementById('btnRemoveSelected');
const btnPrintPdf = document.getElementById('btnPrintPdf');
const densityBtns = Array.from(document.querySelectorAll('.density-btn'));

let currentDoc = null;
let selectedElement = null;
let savedRange = null;
let isPrinting = false;
const undoStack = [];
const MAX_UNDO = 30;

function applyDensity(density) {
  a4Page.classList.remove('density-compact', 'density-balanced', 'density-comfortable');
  a4Page.classList.add(`density-${density}`);
  densityBtns.forEach((b) => {
    b.classList.toggle('active', b.dataset.density === density);
  });
}

function countWords(text) {
  const cleaned = (text || '').replace(/\s+/g, ' ').trim();
  return cleaned ? cleaned.split(' ').length : 0;
}

function updateStatsPill() {
  if (!currentDoc) return;
  const words = countWords(docBody.innerText || docBody.textContent);
  currentDoc.wordCount = words;
  statsPill.textContent = `הוסרו ${currentDoc.removedCount || 0} רכיבי פרסום/בלגן • ${words} מילים`;
}

function persistDoc() {
  if (!currentDoc || typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) return;
  currentDoc.cleanedHtml = docBody.innerHTML;
  const docSnapshot = { ...currentDoc };
  chrome.storage.local.get('lastCleanedDoc', ({ lastCleanedDoc }) => {
    const isSameDoc =
      !lastCleanedDoc ||
      (docSnapshot.docId && lastCleanedDoc.docId
        ? lastCleanedDoc.docId === docSnapshot.docId
        : lastCleanedDoc.sourceUrl === docSnapshot.sourceUrl && lastCleanedDoc.title === docSnapshot.title);
    if (isSameDoc) {
      chrome.storage.local.set({ lastCleanedDoc: docSnapshot });
    }
  });
}

function clearSelectedElement() {
  if (selectedElement) {
    selectedElement.classList.remove('selected-for-removal');
    selectedElement = null;
  }
}

function getActiveBodyRange() {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
  const raw = sel.getRangeAt(0);
  if (!raw.intersectsNode(docBody)) return null;

  const clamped = raw.cloneRange();
  const bodyRange = document.createRange();
  bodyRange.selectNodeContents(docBody);

  if (clamped.compareBoundaryPoints(Range.START_TO_START, bodyRange) < 0) {
    clamped.setStart(bodyRange.startContainer, bodyRange.startOffset);
  }
  if (clamped.compareBoundaryPoints(Range.END_TO_END, bodyRange) > 0) {
    clamped.setEnd(bodyRange.endContainer, bodyRange.endOffset);
  }

  return clamped.collapsed ? null : clamped;
}

function updateRemoveButtonState() {
  if (isPrinting || !currentDoc) {
    btnRemoveSelected.disabled = true;
    return;
  }
  const hasImg = Boolean(selectedElement && docBody.contains(selectedElement));
  const activeRange = getActiveBodyRange();
  if (activeRange) {
    savedRange = activeRange.cloneRange();
  } else {
    savedRange = null;
  }
  btnRemoveSelected.disabled = !(hasImg || Boolean(activeRange));
}

function reflowAndCleanDocument() {
  const prunableSelector =
    'div, p, section, article, figure, figcaption, span, li, ul, ol, h1, h2, h3, h4, h5, h6, blockquote, tbody, thead, table, a, strong, em, b, i';

  for (let pass = 0; pass < 5; pass++) {
    let removedInPass = 0;
    docBody.querySelectorAll(prunableSelector).forEach((el) => {
      if (el.querySelector('img')) return;
      const text = (el.textContent || '').replace(/[\s\u00A0\u200B-\u200D\uFEFF]+/g, '');
      if (text.length === 0) {
        el.remove();
        removedInPass++;
      }
    });
    if (removedInPass === 0) break;
  }

  const blocks = [docBody, ...Array.from(docBody.querySelectorAll('p, div, li, blockquote, section'))];
  blocks.forEach((block) => {
    while (block.firstChild) {
      const n = block.firstChild;
      if (n.nodeType === Node.ELEMENT_NODE && n.tagName === 'BR') {
        n.remove();
      } else if (n.nodeType === Node.TEXT_NODE && !n.textContent.trim()) {
        n.remove();
      } else {
        break;
      }
    }
    while (block.lastChild) {
      const n = block.lastChild;
      if (n.nodeType === Node.ELEMENT_NODE && n.tagName === 'BR') {
        n.remove();
      } else if (n.nodeType === Node.TEXT_NODE && !n.textContent.trim()) {
        n.remove();
      } else {
        break;
      }
    }

    let prevWasBr = false;
    Array.from(block.childNodes).forEach((node) => {
      if (node.nodeType === Node.TEXT_NODE && !node.textContent.trim()) {
        return;
      }
      if (node.nodeType === Node.ELEMENT_NODE && node.tagName === 'BR') {
        if (prevWasBr) {
          node.remove();
        } else {
          prevWasBr = true;
        }
      } else {
        prevWasBr = false;
      }
    });
  });

  docBody.normalize();
}

function removeSelectedContent() {
  if (isPrinting || !currentDoc) return;

  const hasImg = Boolean(selectedElement && docBody.contains(selectedElement));
  const range = getActiveBodyRange() || (savedRange && docBody.contains(savedRange.commonAncestorContainer) ? savedRange : null);

  if (!hasImg && !range) {
    updateRemoveButtonState();
    return;
  }

  if (hasImg) {
    selectedElement.classList.remove('selected-for-removal');
  }

  undoStack.push({
    html: docBody.innerHTML,
    removedCount: currentDoc.removedCount || 0
  });
  if (undoStack.length > MAX_UNDO) {
    undoStack.shift();
  }

  if (hasImg) {
    selectedElement.remove();
    selectedElement = null;
  } else if (range) {
    range.deleteContents();
  }

  const sel = window.getSelection();
  if (sel) sel.removeAllRanges();
  savedRange = null;

  reflowAndCleanDocument();

  currentDoc.removedCount = (currentDoc.removedCount || 0) + 1;
  updateStatsPill();
  persistDoc();
  updateRemoveButtonState();
}

function undoLastRemoval() {
  if (isPrinting || !currentDoc || undoStack.length === 0) return;
  const prev = undoStack.pop();
  clearSelectedElement();
  const sel = window.getSelection();
  if (sel) sel.removeAllRanges();
  savedRange = null;

  docBody.innerHTML = prev.html;
  docBody.querySelectorAll('.selected-for-removal').forEach((el) => {
    el.classList.remove('selected-for-removal');
  });
  currentDoc.removedCount = prev.removedCount;
  updateStatsPill();
  persistDoc();
  updateRemoveButtonState();
}

densityBtns.forEach((b) => {
  b.addEventListener('click', () => applyDensity(b.dataset.density));
});

btnRemoveSelected.addEventListener('mousedown', (e) => {
  e.preventDefault();
});

btnRemoveSelected.addEventListener('click', () => {
  removeSelectedContent();
});

docBody.addEventListener('click', (e) => {
  const img = e.target && e.target.closest ? e.target.closest('img') : null;
  if (img && docBody.contains(img)) {
    e.preventDefault();
    if (selectedElement === img) {
      clearSelectedElement();
    } else {
      clearSelectedElement();
      const sel = window.getSelection();
      if (sel) sel.removeAllRanges();
      selectedElement = img;
      img.classList.add('selected-for-removal');
    }
    updateRemoveButtonState();
    return;
  }
  clearSelectedElement();
  updateRemoveButtonState();
});

document.addEventListener('click', (e) => {
  if (e.target === btnRemoveSelected || btnRemoveSelected.contains(e.target)) return;
  if (docBody.contains(e.target)) return;
  if (selectedElement) {
    clearSelectedElement();
    updateRemoveButtonState();
  }
});

document.addEventListener('selectionchange', () => {
  const activeRange = getActiveBodyRange();
  if (activeRange && selectedElement) {
    clearSelectedElement();
  }
  updateRemoveButtonState();
});

document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
    if (undoStack.length > 0) {
      e.preventDefault();
      undoLastRemoval();
    }
    return;
  }
  if ((e.key === 'Delete' || e.key === 'Backspace') && selectedElement && docBody.contains(selectedElement)) {
    e.preventDefault();
    removeSelectedContent();
  }
});

btnPrintPdf.addEventListener('click', () => {
  clearSelectedElement();
  const sel = window.getSelection();
  if (sel) sel.removeAllRanges();
  window.print();
});

window.addEventListener('beforeprint', () => {
  isPrinting = true;
  clearSelectedElement();
  updateRemoveButtonState();
});

window.addEventListener('afterprint', () => {
  isPrinting = false;
  updateRemoveButtonState();
});

chrome.storage.local.get('lastCleanedDoc', ({ lastCleanedDoc }) => {
  if (!lastCleanedDoc) {
    docTitle.textContent = 'לא נמצא מסמך להצגה';
    docBody.textContent = 'לחץ על סמל התוסף בדף אינטרנט ובחר "סדר וצור PDF נקי".';
    updateRemoveButtonState();
    return;
  }

  currentDoc = { ...lastCleanedDoc };
  document.title = `${currentDoc.title} — PDF נקי`;
  a4Page.setAttribute('dir', currentDoc.dir || 'rtl');
  docTitle.textContent = currentDoc.title;
  docMeta.textContent = `מקור: ${currentDoc.domain} • תאריך: ${currentDoc.dateStr} • ${currentDoc.sourceUrl}`;
  docBody.innerHTML = currentDoc.cleanedHtml;

  const opts = currentDoc.options || {};
  copyrightBar.style.display = opts.includeCopyright === false ? 'none' : 'block';
  applyDensity(opts.density || 'balanced');

  updateStatsPill();
  updateRemoveButtonState();
});
