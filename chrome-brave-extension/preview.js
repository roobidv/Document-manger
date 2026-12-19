const a4Page = document.getElementById('a4Page');
const copyrightBar = document.getElementById('copyrightBar');
const docTitle = document.getElementById('docTitle');
const docMeta = document.getElementById('docMeta');
const docBody = document.getElementById('docBody');
const docSourceFooter = document.getElementById('docSourceFooter');
const docSourceLink = document.getElementById('docSourceLink');
const btnHideSource = document.getElementById('btnHideSource');
const stampsLayer = document.getElementById('stampsLayer');
const statsPill = document.getElementById('statsPill');
const btnStamp = document.getElementById('btnStamp');
const btnRemoveSelected = document.getElementById('btnRemoveSelected');
const btnEditText = document.getElementById('btnEditText');
const fmtGroup = document.getElementById('fmtGroup');
const btnFind = document.getElementById('btnFind');
const findBar = document.getElementById('findBar');
const findInput = document.getElementById('findInput');
const findCount = document.getElementById('findCount');
const btnFindPrev = document.getElementById('btnFindPrev');
const btnFindNext = document.getElementById('btnFindNext');
const findWholeWord = document.getElementById('findWholeWord');
const findScopeGroup = document.getElementById('findScopeGroup');
const findFmtGroup = document.getElementById('findFmtGroup');
const findReplaceInput = document.getElementById('findReplaceInput');
const btnFindReplace = document.getElementById('btnFindReplace');
const btnFindClose = document.getElementById('btnFindClose');
const fmtButtons = Array.from(fmtGroup.querySelectorAll('.fmt-btn'));
const btnPrintPdf = document.getElementById('btnPrintPdf');
const btnCopyName = document.getElementById('btnCopyName');
const densityBtns = Array.from(document.querySelectorAll('.density-btn'));

const stampPlacementBanner = document.getElementById('stampPlacementBanner');
const btnCancelPlace = document.getElementById('btnCancelPlace');
const btnPlaceChange = document.getElementById('btnPlaceChange');
const btnStampMenu = document.getElementById('btnStampMenu');
const placingName = document.getElementById('placingName');

const undoTooltip = document.getElementById('undoTooltip');
const undoTooltipMsg = document.getElementById('undoTooltipMsg');
const btnToastUndo = document.getElementById('btnToastUndo');

const stampModal = document.getElementById('stampModal');
const btnCloseStampModal = document.getElementById('btnCloseStampModal');
const stampLineInputs = [
  document.getElementById('stampLine1'),
  document.getElementById('stampLine2'),
  document.getElementById('stampLine3'),
  document.getElementById('stampLine4')
];
const stampLineColorInputs = [1, 2, 3, 4].map((n) => document.getElementById(`stampLineColor${n}`));
const stampCustomColor = document.getElementById('stampCustomColor');
const stampImageInput = document.getElementById('stampImageInput');
const btnStampImage = document.getElementById('btnStampImage');
const btnStampImageRemove = document.getElementById('btnStampImageRemove');
const stampTextPosGroup = document.getElementById('stampTextPosGroup');
const stampColorTargetGroup = document.getElementById('stampColorTargetGroup');
const stampLineScaleLabels = [1, 2, 3, 4].map((n) => document.getElementById(`stampLineScale${n}`));
const linesGrid = document.querySelector('#stampModal .lines-grid');
const stampColorGroup = document.getElementById('stampColorGroup');
const stampShapeGroup = document.getElementById('stampShapeGroup');
const stampSizeGroup = document.getElementById('stampSizeGroup');
const stampAngleGroup = document.getElementById('stampAngleGroup');
const stampLivePreview = document.getElementById('stampLivePreview');
const btnSaveAndPlaceStamp = document.getElementById('btnSaveAndPlaceStamp');
const btnSaveStampOnly = document.getElementById('btnSaveStampOnly');
const savedStampsList = document.getElementById('savedStampsList');

const DEFAULT_SAVED_STAMPS = [
  {
    id: 'preset-approved',
    lines: ['אושר', 'נבדק ונשמר'],
    color: '#B91C1C',
    shape: 'double',
    size: 'md',
    angle: -6
  },
  {
    id: 'preset-confidential',
    lines: ['לשימוש פנימי בלבד'],
    color: '#1B3A6B',
    shape: 'rounded',
    size: 'md',
    angle: 0
  }
];

let currentDoc = null;
let selectedElement = null;
let selectedStampId = null;
let savedRange = null;
let isPrinting = false;
let textEditMode = false;
let editBurstOpen = false;
let lastEditInputAt = 0;
let editPersistTimer = null;
const EDIT_BURST_GAP_MS = 1200;
let sourceHidden = false;
let metaHidden = false;
let placedStamps = [];
let savedStamps = [];
let activeStampToPlace = null;
let lastUsedStamp = null;
let stampGhostEl = null;
let stampEditorBaseline = '';
let editingStampId = null;
let stampImageLoadSeq = 0;
let suppressNextPlacementClick = false;
let toastTimer = null;

const DEFAULT_STAMP_COLOR = '#B91C1C';
const STAMP_IMAGE_MAX_PX = 360;

function defaultEditorStyle() {
  return {
    color: DEFAULT_STAMP_COLOR,
    shape: 'double',
    size: 'md',
    angle: -6,
    lineColors: [DEFAULT_STAMP_COLOR, DEFAULT_STAMP_COLOR, DEFAULT_STAMP_COLOR, DEFAULT_STAMP_COLOR],
    lineBold: [true, true, true, true],
    lineScale: [1, 1, 1, 1],
    image: null,
    textPos: 'below'
  };
}

const LINE_SCALE_MIN = 0.6;
const LINE_SCALE_MAX = 2.4;
const LINE_SCALE_STEP = 0.1;
let colorTarget = 'all';

let editorStyle = defaultEditorStyle();

const undoStack = [];
const MAX_UNDO = 40;

function cloneStamp(s) {
  const copy = { ...s, lines: [...(s.lines || [])] };
  if (Array.isArray(s.lineColors)) copy.lineColors = [...s.lineColors];
  if (Array.isArray(s.lineBold)) copy.lineBold = [...s.lineBold];
  if (Array.isArray(s.lineScale)) copy.lineScale = [...s.lineScale];
  return copy;
}

function stampLineBold(stamp, idx) {
  return !(Array.isArray(stamp.lineBold) && stamp.lineBold[idx] === false);
}

function stampLineScale(stamp, idx) {
  const v = Array.isArray(stamp.lineScale) ? Number(stamp.lineScale[idx]) : NaN;
  return Number.isFinite(v) && v > 0 ? v : 1;
}

function cloneStamps(list) {
  return (list || []).map(cloneStamp);
}

function stampLineColor(stamp, idx) {
  const colors = Array.isArray(stamp.lineColors) ? stamp.lineColors : [];
  return colors[idx] || stamp.color || DEFAULT_STAMP_COLOR;
}

function buildStampContent(container, stamp) {
  const lines = stamp.lines || [];
  const text = document.createElement('div');
  text.className = 'stamp-text';
  lines.forEach((line, idx) => {
    const lineEl = document.createElement('span');
    lineEl.className = 'stamp-line';
    lineEl.textContent = line;
    lineEl.style.color = stampLineColor(stamp, idx);
    lineEl.style.fontWeight = stampLineBold(stamp, idx) ? '800' : '400';
    lineEl.style.fontSize = `${stampLineScale(stamp, idx)}em`;
    text.appendChild(lineEl);
  });

  if (!stamp.image) {
    container.appendChild(text);
    return;
  }

  const figure = document.createElement('div');
  figure.className = `stamp-figure${stamp.textPos === 'over' ? ' text-over' : ''}`;
  const img = document.createElement('img');
  img.className = 'stamp-img';
  img.src = stamp.image;
  img.alt = '';
  img.draggable = false;
  figure.appendChild(img);
  if (lines.length > 0) figure.appendChild(text);
  container.appendChild(figure);
}

function resizeImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('bad image'));
      img.onload = () => {
        const scale = Math.min(1, STAMP_IMAGE_MAX_PX / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/png'));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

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

function renderSourceVisibility() {
  if (!currentDoc) return;
  docMeta.classList.toggle('hidden', metaHidden);
  const hasUrl = Boolean(currentDoc.sourceUrl);
  if (sourceHidden || !hasUrl) {
    docSourceFooter.classList.add('hidden');
    docMeta.textContent = `תאריך: ${currentDoc.dateStr || ''}`;
  } else {
    docSourceFooter.classList.remove('hidden');
    docSourceLink.href = currentDoc.sourceUrl;
    docSourceLink.textContent = currentDoc.sourceUrl;
    docMeta.textContent = `מקור: ${currentDoc.domain} • תאריך: ${currentDoc.dateStr} • ${currentDoc.sourceUrl}`;
  }
}

function persistDoc() {
  if (!currentDoc || typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) return;
  currentDoc.cleanedHtml = docBody.innerHTML;
  const editedTitle = docTitle.textContent.replace(/\s+/g, ' ').trim();
  if (editedTitle) currentDoc.title = editedTitle;
  currentDoc.sourceHidden = sourceHidden;
  currentDoc.metaHidden = metaHidden;
  currentDoc.placedStamps = cloneStamps(placedStamps);
  const docSnapshot = { ...currentDoc };
  chrome.storage.local.get('lastCleanedDoc', ({ lastCleanedDoc }) => {
    const isSameDoc =
      !lastCleanedDoc ||
      (docSnapshot.docId && lastCleanedDoc.docId
        ? lastCleanedDoc.docId === docSnapshot.docId
        : lastCleanedDoc.sourceUrl === docSnapshot.sourceUrl &&
          (lastCleanedDoc.originalTitle || lastCleanedDoc.title) === docSnapshot.originalTitle);
    if (isSameDoc) {
      chrome.storage.local.set({ lastCleanedDoc: docSnapshot }, () => {
        if (chrome.runtime && chrome.runtime.lastError) {
          showUndoTooltip('אחסון הדפדפן מלא — השינויים לא יישמרו לאחר רענון', false);
        }
      });
    }
  });
}

function updateSavedStampsStorage(mutator) {
  if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) {
    savedStamps = mutator(cloneStamps(savedStamps));
    renderSavedStampsList();
    return;
  }
  chrome.storage.local.get('savedStamps', ({ savedStamps: latest }) => {
    const base = Array.isArray(latest) ? cloneStamps(latest) : cloneStamps(savedStamps);
    const next = mutator(cloneStamps(base));
    chrome.storage.local.set({ savedStamps: cloneStamps(next) }, () => {
      if (chrome.runtime && chrome.runtime.lastError) {
        savedStamps = base;
        renderSavedStampsList();
        alert('אחסון התוסף מלא — לא ניתן לשמור את החותמת. מחק חותמות תמונה ישנות ונסה שוב.');
        return;
      }
      savedStamps = next;
      renderSavedStampsList();
    });
  });
}

function showUndoTooltip(message, showUndoBtn = true) {
  if (isPrinting) return;
  undoTooltipMsg.textContent = message;
  btnToastUndo.style.display = showUndoBtn && undoStack.length > 0 ? 'inline-block' : 'none';
  undoTooltip.classList.add('visible');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    undoTooltip.classList.remove('visible');
  }, 4500);
}

function hideUndoTooltip() {
  if (toastTimer) clearTimeout(toastTimer);
  undoTooltip.classList.remove('visible');
}

function pushUndoSnapshot() {
  if (!currentDoc) return;
  const hadSelectedImg = Boolean(selectedElement && docBody.contains(selectedElement));
  if (hadSelectedImg) {
    selectedElement.classList.remove('selected-for-removal');
  }
  editBurstOpen = false;
  undoStack.push({
    title: docTitle.textContent,
    html: docBody.innerHTML,
    removedCount: currentDoc.removedCount || 0,
    sourceHidden,
    metaHidden,
    placedStamps: cloneStamps(placedStamps)
  });
  if (undoStack.length > MAX_UNDO) {
    undoStack.shift();
  }
  if (hadSelectedImg) {
    selectedElement.classList.add('selected-for-removal');
  }
}

function clearSelectionState() {
  if (selectedElement) {
    selectedElement.classList.remove('selected-for-removal');
    selectedElement = null;
  }
  if (selectedStampId) {
    selectedStampId = null;
    stampsLayer.querySelectorAll('.placed-stamp.selected-for-removal').forEach((el) => {
      el.classList.remove('selected-for-removal');
    });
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

function metaIsTargeted() {
  if (metaHidden) return false;
  if (selectedElement === docMeta) return true;
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return false;
  return sel.getRangeAt(0).intersectsNode(docMeta);
}

function updateRemoveButtonState() {
  if (isPrinting || !currentDoc) {
    btnRemoveSelected.disabled = true;
    return;
  }
  const hasImg = Boolean(selectedElement && docBody.contains(selectedElement));
  const hasStamp = Boolean(selectedStampId && placedStamps.some((s) => s.id === selectedStampId));
  const activeRange = getActiveBodyRange();
  if (activeRange) {
    savedRange = activeRange.cloneRange();
  } else {
    savedRange = null;
  }
  btnRemoveSelected.disabled = !(hasImg || hasStamp || Boolean(activeRange) || metaIsTargeted());
  fmtButtons.forEach((b) => {
    b.disabled = !activeRange;
  });
}

function applyTextFormat(kind, value) {
  if (isPrinting || !currentDoc) return;
  const range = getActiveBodyRange() || (savedRange && docBody.contains(savedRange.commonAncestorContainer) ? savedRange : null);
  if (!range) {
    updateRemoveButtonState();
    return;
  }
  pushUndoSnapshot();
  const sel = window.getSelection();
  docBody.contentEditable = 'true';
  sel.removeAllRanges();
  sel.addRange(range);
  document.execCommand('styleWithCSS', false, true);
  if (kind === 'bold') {
    document.execCommand('bold', false, null);
  } else {
    document.execCommand('hiliteColor', false, value);
  }
  if (!textEditMode) docBody.removeAttribute('contenteditable');
  persistDoc();
  updateRemoveButtonState();
  const msg =
    kind === 'bold'
      ? 'ההדגשה עודכנה • לביטול הפעולה האחרונה לחץ'
      : value === 'transparent'
        ? 'המרקר הוסר • לביטול הפעולה האחרונה לחץ'
        : 'המרקר הוחל • לביטול הפעולה האחרונה לחץ';
  showUndoTooltip(msg);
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

  const hasStamp = Boolean(selectedStampId && placedStamps.some((s) => s.id === selectedStampId));
  const hasImg = Boolean(selectedElement && docBody.contains(selectedElement));
  const range = getActiveBodyRange() || (savedRange && docBody.contains(savedRange.commonAncestorContainer) ? savedRange : null);
  const hasMeta = metaIsTargeted();

  if (!hasStamp && !hasImg && !range && !hasMeta) {
    updateRemoveButtonState();
    return;
  }

  pushUndoSnapshot();

  if (hasStamp) {
    placedStamps = placedStamps.filter((s) => s.id !== selectedStampId);
    selectedStampId = null;
    renderPlacedStamps();
    persistDoc();
    updateRemoveButtonState();
    showUndoTooltip('החותמת הוסרה • לביטול הפעולה האחרונה לחץ');
    return;
  }

  if (hasMeta) {
    metaHidden = true;
    docMeta.classList.remove('selected-for-removal');
    if (selectedElement === docMeta) selectedElement = null;
    renderSourceVisibility();
  }
  if (hasImg) {
    selectedElement.classList.remove('selected-for-removal');
    selectedElement.remove();
    selectedElement = null;
  } else if (range) {
    range.deleteContents();
  }

  const sel = window.getSelection();
  if (sel) sel.removeAllRanges();
  savedRange = null;

  reflowAndCleanDocument();
  clampPlacedStampsToLayer();

  currentDoc.removedCount = (currentDoc.removedCount || 0) + 1;
  updateStatsPill();
  persistDoc();
  updateRemoveButtonState();
  showUndoTooltip('המסומן הוסר והעמוד עוצב מחדש • לביטול לחץ');
}

function undoLastAction() {
  if (isPrinting || !currentDoc || undoStack.length === 0) return;
  const prev = undoStack.pop();
  editBurstOpen = false;
  clearSelectionState();
  const sel = window.getSelection();
  if (sel) sel.removeAllRanges();
  savedRange = null;

  docBody.innerHTML = prev.html;
  if (typeof prev.title === 'string') {
    docTitle.textContent = prev.title;
    currentDoc.title = prev.title;
    document.title = suggestedPdfFileName();
  }
  docBody.querySelectorAll('.selected-for-removal').forEach((el) => {
    el.classList.remove('selected-for-removal');
  });
  currentDoc.removedCount = prev.removedCount;
  sourceHidden = Boolean(prev.sourceHidden);
  metaHidden = Boolean(prev.metaHidden);
  placedStamps = cloneStamps(prev.placedStamps);

  renderSourceVisibility();
  renderPlacedStamps();
  updateStatsPill();
  persistDoc();
  updateRemoveButtonState();
  showUndoTooltip('הפעולה האחרונה בוטלה ✓', false);
}

/* ==================== STAMPS ==================== */

function getEditorLines() {
  return stampLineInputs.map((inp) => inp.value.trim()).filter(Boolean).slice(0, 4);
}

function getEditorLineIndexes() {
  return stampLineInputs.map((inp, idx) => (inp.value.trim() ? idx : -1)).filter((i) => i >= 0);
}

function getEditorLineColors() {
  return getEditorLineIndexes().map((i) => editorStyle.lineColors[i] || editorStyle.color);
}

function getEditorLineBold() {
  return getEditorLineIndexes().map((i) => editorStyle.lineBold[i] !== false);
}

function getEditorLineScale() {
  return getEditorLineIndexes().map((i) => editorStyle.lineScale[i] || 1);
}

function updateStampPreview() {
  const lines = getEditorLines();
  stampLivePreview.innerHTML = '';
  stampLivePreview.className = `placed-stamp shape-${editorStyle.shape} size-${editorStyle.size}`;
  stampLivePreview.style.color = editorStyle.color;
  stampLivePreview.style.transform = `rotate(${editorStyle.angle}deg)`;
  const previewStamp = {
    lines: lines.length > 0 || editorStyle.image ? lines : ['שורה 1 לדוגמה'],
    lineColors: lines.length > 0 ? getEditorLineColors() : [editorStyle.color],
    lineBold: lines.length > 0 ? getEditorLineBold() : [true],
    lineScale: lines.length > 0 ? getEditorLineScale() : [1],
    color: editorStyle.color,
    image: editorStyle.image,
    textPos: editorStyle.textPos
  };
  buildStampContent(stampLivePreview, previewStamp);
}

function syncEditorStyleControls() {
  stampColorGroup.querySelectorAll('.color-swatch').forEach((b) => {
    b.classList.toggle('active', b.dataset.color.toLowerCase() === editorStyle.color.toLowerCase());
  });
  stampCustomColor.value = editorStyle.color;
  stampLineColorInputs.forEach((inp, idx) => {
    inp.value = editorStyle.lineColors[idx] || editorStyle.color;
  });
  linesGrid.querySelectorAll('.line-bold').forEach((b) => {
    b.classList.toggle('active', editorStyle.lineBold[Number(b.dataset.line)] !== false);
  });
  stampLineScaleLabels.forEach((lbl, idx) => {
    lbl.textContent = `${Math.round((editorStyle.lineScale[idx] || 1) * 100)}%`;
  });
  stampColorTargetGroup.querySelectorAll('.style-chip').forEach((b) => {
    b.classList.toggle('active', b.dataset.target === String(colorTarget));
  });
  const hasImage = Boolean(editorStyle.image);
  btnStampImage.textContent = hasImage ? 'החלף תמונה' : 'העלה תמונה מקובץ';
  btnStampImageRemove.hidden = !hasImage;
  stampTextPosGroup.hidden = !hasImage;
  stampTextPosGroup.querySelectorAll('.style-chip').forEach((b) => {
    b.classList.toggle('active', b.dataset.textpos === editorStyle.textPos);
  });
  stampShapeGroup.querySelectorAll('.style-chip').forEach((b) => {
    b.classList.toggle('active', b.dataset.shape === editorStyle.shape);
  });
  stampSizeGroup.querySelectorAll('.style-chip').forEach((b) => {
    b.classList.toggle('active', b.dataset.size === editorStyle.size);
  });
  stampAngleGroup.querySelectorAll('.style-chip').forEach((b) => {
    b.classList.toggle('active', Number(b.dataset.angle) === Number(editorStyle.angle));
  });
  updateStampPreview();
}

function cancelPendingStampImageLoad() {
  stampImageLoadSeq += 1;
  btnSaveStampOnly.disabled = false;
  btnSaveAndPlaceStamp.disabled = false;
}

function loadStampIntoEditor(stamp) {
  cancelPendingStampImageLoad();
  editingStampId = stamp ? stamp.id : null;
  const lines = stamp ? stamp.lines || [] : [];
  stampLineInputs.forEach((inp, idx) => {
    inp.value = lines[idx] || '';
  });
  editorStyle = stamp
    ? {
        color: stamp.color || DEFAULT_STAMP_COLOR,
        shape: stamp.shape || 'double',
        size: stamp.size || 'md',
        angle: Number(stamp.angle || 0),
        lineColors: [0, 1, 2, 3].map((i) => stampLineColor(stamp, i)),
        lineBold: [0, 1, 2, 3].map((i) => stampLineBold(stamp, i)),
        lineScale: [0, 1, 2, 3].map((i) => stampLineScale(stamp, i)),
        image: stamp.image || null,
        textPos: stamp.textPos || 'below'
      }
    : defaultEditorStyle();
  colorTarget = 'all';
  syncEditorStyleControls();
  markStampEditorClean();
}

function renderSavedStampsList() {
  savedStampsList.innerHTML = '';
  if (savedStamps.length === 0) {
    const empty = document.createElement('div');
    empty.style.fontSize = '12px';
    empty.style.color = '#64748B';
    empty.textContent = 'אין חותמות שמורות עדיין. צור חותמת למעלה ולחץ "שמור".';
    savedStampsList.appendChild(empty);
    return;
  }

  savedStamps.forEach((st) => {
    const row = document.createElement('div');
    row.className = 'saved-stamp-item';

    const meta = document.createElement('div');
    meta.className = 'saved-stamp-meta';
    meta.style.color = st.color || '#102547';
    if (st.image) {
      const thumb = document.createElement('img');
      thumb.className = 'saved-stamp-thumb';
      thumb.src = st.image;
      thumb.alt = '';
      meta.appendChild(thumb);
    }
    (st.lines || []).forEach((line, idx) => {
      if (idx > 0) meta.appendChild(document.createTextNode(' • '));
      const part = document.createElement('span');
      part.style.color = stampLineColor(st, idx);
      part.style.fontWeight = stampLineBold(st, idx) ? '800' : '400';
      part.textContent = line;
      meta.appendChild(part);
    });

    const btns = document.createElement('div');
    btns.className = 'saved-stamp-btns';

    const btnPlace = document.createElement('button');
    btnPlace.type = 'button';
    btnPlace.className = 'btn-mini primary';
    btnPlace.textContent = 'הצב בדף';
    btnPlace.addEventListener('click', () => {
      closeStampModal();
      enterPlacementMode(st);
    });

    const btnEdit = document.createElement('button');
    btnEdit.type = 'button';
    btnEdit.className = 'btn-mini';
    btnEdit.textContent = 'ערוך';
    btnEdit.addEventListener('click', () => loadStampIntoEditor(st));

    const btnDel = document.createElement('button');
    btnDel.type = 'button';
    btnDel.className = 'btn-mini danger';
    btnDel.textContent = 'מחק';
    btnDel.addEventListener('click', () => {
      if (editingStampId === st.id) editingStampId = null;
      updateSavedStampsStorage((list) => list.filter((item) => item.id !== st.id));
    });

    btns.append(btnPlace, btnEdit, btnDel);
    row.append(meta, btns);
    savedStampsList.appendChild(row);
  });
}

function saveCurrentEditorStamp() {
  const lines = getEditorLines();
  if (lines.length === 0 && !editorStyle.image) {
    stampLineInputs[0].focus();
    return null;
  }
  const stampObj = {
    id: editingStampId || `stamp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    lines,
    lineColors: getEditorLineColors(),
    lineBold: getEditorLineBold(),
    lineScale: getEditorLineScale(),
    color: editorStyle.color,
    shape: editorStyle.shape,
    size: editorStyle.size,
    angle: Number(editorStyle.angle),
    image: editorStyle.image || null,
    textPos: editorStyle.textPos
  };
  editingStampId = null;
  markStampEditorClean();
  updateSavedStampsStorage((list) => {
    const idx = list.findIndex((s) => s.id === stampObj.id);
    if (idx >= 0) {
      list[idx] = stampObj;
    } else {
      list.unshift(stampObj);
    }
    return list;
  });
  return stampObj;
}

function openStampModal() {
  exitPlacementMode();
  renderSavedStampsList();
  syncEditorStyleControls();
  stampModal.classList.add('open');
  stampLineInputs[0].focus();
  setColorTarget('all');
  markStampEditorClean();
}

function closeStampModal() {
  cancelPendingStampImageLoad();
  editingStampId = null;
  stampModal.classList.remove('open');
}

function setTextEditMode(on) {
  if (on && (isPrinting || !currentDoc)) return;
  textEditMode = on;
  editBurstOpen = false;
  btnEditText.classList.toggle('active', on);
  btnEditText.textContent = on ? 'סיים עריכה' : 'ערוך טקסט';
  docBody.classList.toggle('editing', on);
  docTitle.classList.toggle('editing', on);
  if (on) {
    docTitle.contentEditable = 'true';
    docTitle.spellcheck = false;
  } else {
    docTitle.removeAttribute('contenteditable');
    const cleanTitle = docTitle.textContent.replace(/\s+/g, ' ').trim();
    docTitle.textContent = cleanTitle || (currentDoc && currentDoc.title) || '';
    document.title = suggestedPdfFileName();
  }
  if (on) {
    clearSelectionState();
    docBody.contentEditable = 'true';
    docBody.spellcheck = false;
    docBody.focus({ preventScroll: true });
    showUndoTooltip('מצב עריכה: סמן טקסט והקלד במקומו • לביטול לחץ', true);
  } else {
    docBody.removeAttribute('contenteditable');
    if (editPersistTimer) {
      clearTimeout(editPersistTimer);
      editPersistTimer = null;
    }
    reflowAndCleanDocument();
    clampPlacedStampsToLayer();
    updateStatsPill();
    persistDoc();
  }
  updateRemoveButtonState();
}

function enterPlacementMode(stamp) {
  if (textEditMode) setTextEditMode(false);
  activeStampToPlace = cloneStamp(stamp);
  lastUsedStamp = cloneStamp(stamp);
  delete lastUsedStamp.xPct;
  delete lastUsedStamp.yPx;
  delete lastUsedStamp.yPct;
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    chrome.storage.local.set({ lastUsedStamp });
  }
  placingName.textContent = (stamp.lines || []).join(' • ') || 'חותמת תמונה';
  createStampGhost();
  clearSelectionState();
  const sel = window.getSelection();
  if (sel) sel.removeAllRanges();
  a4Page.classList.add('stamp-placement-mode');
  stampPlacementBanner.classList.add('visible');
  btnStamp.classList.add('placing');
  updateRemoveButtonState();
}

function createStampGhost() {
  removeStampGhost();
  const st = activeStampToPlace;
  const el = document.createElement('div');
  el.className = `placed-stamp stamp-ghost shape-${st.shape || 'double'} size-${st.size || 'md'}`;
  el.style.color = st.color || DEFAULT_STAMP_COLOR;
  el.style.transform = `translate(-50%, -50%) rotate(${Number(st.angle || 0)}deg)`;
  buildStampContent(el, st);
  a4Page.appendChild(el);
  stampGhostEl = el;
  const pageRect = a4Page.getBoundingClientRect();
  const visTop = Math.max(pageRect.top, 0);
  const visBottom = Math.min(pageRect.bottom, window.innerHeight);
  moveStampGhost(pageRect.left + pageRect.width / 2, (visTop + visBottom) / 2);
}

function moveStampGhost(clientX, clientY) {
  if (!stampGhostEl) return;
  const pageRect = a4Page.getBoundingClientRect();
  stampGhostEl.style.left = `${clientX - pageRect.left}px`;
  stampGhostEl.style.top = `${clientY - pageRect.top}px`;
  stampGhostEl.style.display = '';
}

function removeStampGhost() {
  if (stampGhostEl) stampGhostEl.remove();
  stampGhostEl = null;
}

function startStampingLastUsed() {
  const st = lastUsedStamp || savedStamps[0];
  if (st) {
    enterPlacementMode(st);
  } else {
    openStampModal();
  }
}

function editorSignature() {
  return JSON.stringify({ lines: stampLineInputs.map((i) => i.value), style: editorStyle });
}

function markStampEditorClean() {
  stampEditorBaseline = editorSignature();
}

function stampEditorHasUnsaved() {
  if (!stampModal.classList.contains('open')) return false;
  const hasContent = getEditorLines().length > 0 || Boolean(editorStyle.image);
  return hasContent && editorSignature() !== stampEditorBaseline;
}

function requestCloseStampModal() {
  if (stampEditorHasUnsaved()) {
    const save = confirm('החותמת שעיצבת עדיין לא נשמרה.\n\nאישור — שמור אותה לרשימת החותמות וצא.\nביטול — צא בלי לשמור.');
    if (save && !saveCurrentEditorStamp()) return;
  }
  closeStampModal();
}

function exitPlacementMode() {
  removeStampGhost();
  activeStampToPlace = null;
  a4Page.classList.remove('stamp-placement-mode');
  stampPlacementBanner.classList.remove('visible');
  btnStamp.classList.remove('placing');
}

function attachStampDrag(el, stampObj) {
  el.addEventListener('mousedown', (e) => {
    if (e.target && e.target.classList.contains('stamp-delete-x')) return;
    e.preventDefault();
    e.stopPropagation();

    const rect = stampsLayer.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const origXPct = stampObj.xPct;
    const origYPx = typeof stampObj.yPx === 'number' ? stampObj.yPx : (stampObj.yPct / 100) * rect.height;
    let moved = false;
    let snapshotTaken = false;

    const onMove = (ev) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!moved && Math.hypot(dx, dy) > 3) {
        moved = true;
        if (!snapshotTaken) {
          pushUndoSnapshot();
          snapshotTaken = true;
        }
      }
      if (!moved) return;
      const halfW = el.offsetWidth / 2;
      const halfH = el.offsetHeight / 2;
      const minXPct = rect.width > 0 ? Math.min(50, (halfW / rect.width) * 100) : 0;
      const maxXPct = 100 - minXPct;
      const newX = Math.max(minXPct, Math.min(maxXPct, origXPct + (dx / rect.width) * 100));
      const newY = Math.max(halfH, Math.min(Math.max(halfH, rect.height - halfH), origYPx + dy));
      stampObj.xPct = newX;
      stampObj.yPx = newY;
      el.style.left = `${newX}%`;
      el.style.top = `${newY}px`;
    };

    const onUp = () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      suppressNextPlacementClick = true;
      setTimeout(() => {
        suppressNextPlacementClick = false;
      }, 0);
      if (moved) {
        persistDoc();
      } else {
        const wasSelected = selectedStampId === stampObj.id;
        clearSelectionState();
        const sel = window.getSelection();
        if (sel) sel.removeAllRanges();
        if (!wasSelected) {
          selectedStampId = stampObj.id;
          el.classList.add('selected-for-removal');
        }
        updateRemoveButtonState();
      }
    };

    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  });
}

function renderPlacedStamps() {
  stampsLayer.innerHTML = '';
  placedStamps.forEach((st) => {
    const el = document.createElement('div');
    el.className = `placed-stamp shape-${st.shape || 'double'} size-${st.size || 'md'}`;
    if (selectedStampId === st.id) {
      el.classList.add('selected-for-removal');
    }
    el.dataset.stampId = st.id;
    el.style.color = st.color || '#B91C1C';
    el.style.left = `${st.xPct}%`;
    el.style.top = typeof st.yPx === 'number' ? `${st.yPx}px` : `${st.yPct}%`;
    el.style.transform = `translate(-50%, -50%) rotate(${Number(st.angle || 0)}deg)`;
    el.title = 'גרור להזזה • לחץ לבחירה ומחיקה (ביטול: Ctrl+Z)';

    buildStampContent(el, st);

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'stamp-delete-x';
    delBtn.textContent = '×';
    delBtn.title = 'הסר חותמת (ביטול: Ctrl+Z)';
    delBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      pushUndoSnapshot();
      placedStamps = placedStamps.filter((item) => item.id !== st.id);
      if (selectedStampId === st.id) selectedStampId = null;
      renderPlacedStamps();
      persistDoc();
      updateRemoveButtonState();
      showUndoTooltip('החותמת הוסרה • לביטול הפעולה האחרונה לחץ');
    });
    el.appendChild(delBtn);

    attachStampDrag(el, st);
    stampsLayer.appendChild(el);
  });
}

function clampPlacedStampsToLayer() {
  const rect = stampsLayer.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;
  placedStamps.forEach((st) => {
    const el = stampsLayer.querySelector(`[data-stamp-id="${st.id}"]`);
    if (!el) return;
    const halfW = el.offsetWidth / 2;
    const halfH = el.offsetHeight / 2;
    const minXPct = Math.min(50, (halfW / rect.width) * 100);
    const maxXPct = 100 - minXPct;
    st.xPct = Math.max(minXPct, Math.min(maxXPct, st.xPct));
    const rawY = typeof st.yPx === 'number' ? st.yPx : (st.yPct / 100) * rect.height;
    st.yPx = Math.max(halfH, Math.min(Math.max(halfH, rect.height - halfH), rawY));
    el.style.left = `${st.xPct}%`;
    el.style.top = `${st.yPx}px`;
  });
}

/* ==================== EVENT LISTENERS ==================== */

densityBtns.forEach((b) => {
  b.addEventListener('click', () => applyDensity(b.dataset.density));
});

btnStamp.addEventListener('click', () => {
  if (activeStampToPlace) {
    exitPlacementMode();
  } else {
    startStampingLastUsed();
  }
});

btnStampMenu.addEventListener('click', () => {
  exitPlacementMode();
  openStampModal();
});

btnPlaceChange.addEventListener('click', () => {
  exitPlacementMode();
  openStampModal();
});

a4Page.addEventListener('mousemove', (e) => {
  if (activeStampToPlace) moveStampGhost(e.clientX, e.clientY);
});

a4Page.addEventListener('mouseleave', () => {
  if (stampGhostEl) stampGhostEl.style.display = 'none';
});

window.addEventListener('beforeunload', (e) => {
  if (editPersistTimer) {
    clearTimeout(editPersistTimer);
    editPersistTimer = null;
    persistDoc();
  }
  if (activeStampToPlace || stampEditorHasUnsaved()) {
    e.preventDefault();
    e.returnValue = '';
  }
});

btnCancelPlace.addEventListener('click', exitPlacementMode);
btnCloseStampModal.addEventListener('click', requestCloseStampModal);
let backdropPressStarted = false;
stampModal.addEventListener('mousedown', (e) => {
  backdropPressStarted = e.target === stampModal;
});
stampModal.addEventListener('click', (e) => {
  const startedOnBackdrop = backdropPressStarted;
  backdropPressStarted = false;
  if (e.target === stampModal && startedOnBackdrop) requestCloseStampModal();
});

stampLineInputs.forEach((inp) => {
  inp.addEventListener('input', updateStampPreview);
});

function setEditorMainColor(color) {
  if (colorTarget === 'all') {
    editorStyle.color = color;
    editorStyle.lineColors = [color, color, color, color];
  } else if (colorTarget === 'frame') {
    editorStyle.color = color;
  } else {
    editorStyle.lineColors[Number(colorTarget)] = color;
  }
  syncEditorStyleControls();
}

function setColorTarget(target) {
  colorTarget = target;
  syncEditorStyleControls();
}

stampColorTargetGroup.addEventListener('click', (e) => {
  const btn = e.target.closest('.style-chip');
  if (!btn) return;
  setColorTarget(btn.dataset.target);
});

stampLineInputs.forEach((inp, idx) => {
  inp.addEventListener('focus', () => setColorTarget(String(idx)));
});

linesGrid.addEventListener('click', (e) => {
  const btn = e.target.closest('.line-btn');
  if (!btn) return;
  const idx = Number(btn.dataset.line);
  if (btn.classList.contains('line-bold')) {
    editorStyle.lineBold[idx] = editorStyle.lineBold[idx] === false;
  } else {
    const step = Number(btn.dataset.step) * LINE_SCALE_STEP;
    const next = Math.round(((editorStyle.lineScale[idx] || 1) + step) * 10) / 10;
    editorStyle.lineScale[idx] = Math.max(LINE_SCALE_MIN, Math.min(LINE_SCALE_MAX, next));
  }
  syncEditorStyleControls();
});

stampColorGroup.addEventListener('click', (e) => {
  const btn = e.target.closest('.color-swatch');
  if (!btn) return;
  setEditorMainColor(btn.dataset.color);
});

stampCustomColor.addEventListener('input', () => setEditorMainColor(stampCustomColor.value));

stampLineColorInputs.forEach((inp, idx) => {
  inp.addEventListener('input', () => {
    editorStyle.lineColors[idx] = inp.value;
    colorTarget = String(idx);
    syncEditorStyleControls();
  });
});

btnStampImage.addEventListener('click', () => stampImageInput.click());

stampImageInput.addEventListener('change', async () => {
  const file = stampImageInput.files && stampImageInput.files[0];
  stampImageInput.value = '';
  if (!file) return;
  const seq = ++stampImageLoadSeq;
  btnSaveStampOnly.disabled = true;
  btnSaveAndPlaceStamp.disabled = true;
  try {
    const dataUrl = await resizeImageFile(file);
    if (seq !== stampImageLoadSeq) return;
    editorStyle.image = dataUrl;
  } catch (err) {
    if (seq !== stampImageLoadSeq) return;
    alert('לא ניתן לטעון את התמונה. נסה קובץ PNG או JPG.');
    return;
  } finally {
    if (seq === stampImageLoadSeq) {
      btnSaveStampOnly.disabled = false;
      btnSaveAndPlaceStamp.disabled = false;
    }
  }
  syncEditorStyleControls();
});

btnStampImageRemove.addEventListener('click', () => {
  cancelPendingStampImageLoad();
  editorStyle.image = null;
  syncEditorStyleControls();
});

stampTextPosGroup.addEventListener('click', (e) => {
  const btn = e.target.closest('.style-chip');
  if (!btn) return;
  editorStyle.textPos = btn.dataset.textpos;
  syncEditorStyleControls();
});

stampShapeGroup.addEventListener('click', (e) => {
  const btn = e.target.closest('.style-chip');
  if (!btn) return;
  editorStyle.shape = btn.dataset.shape;
  syncEditorStyleControls();
});

stampSizeGroup.addEventListener('click', (e) => {
  const btn = e.target.closest('.style-chip');
  if (!btn) return;
  editorStyle.size = btn.dataset.size;
  syncEditorStyleControls();
});

stampAngleGroup.addEventListener('click', (e) => {
  const btn = e.target.closest('.style-chip');
  if (!btn) return;
  editorStyle.angle = Number(btn.dataset.angle);
  syncEditorStyleControls();
});

btnSaveStampOnly.addEventListener('click', () => {
  saveCurrentEditorStamp();
});

btnSaveAndPlaceStamp.addEventListener('click', () => {
  const st = saveCurrentEditorStamp();
  if (!st) return;
  closeStampModal();
  enterPlacementMode(st);
});

a4Page.addEventListener(
  'click',
  (e) => {
    if (suppressNextPlacementClick) {
      suppressNextPlacementClick = false;
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (!activeStampToPlace || isPrinting || !currentDoc) return;
    if (e.target && e.target.closest && e.target.closest('.placed-stamp')) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = stampsLayer.getBoundingClientRect();
    const xPct = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const yPx = Math.max(0, Math.min(rect.height, e.clientY - rect.top));

    pushUndoSnapshot();
    const newStamp = {
      ...cloneStamp(activeStampToPlace),
      id: `placed-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      xPct,
      yPx
    };
    placedStamps.push(newStamp);
    renderPlacedStamps();
    clampPlacedStampsToLayer();
    persistDoc();
    showUndoTooltip('החותמת הוצבה (ניתן לגרור או להוסיף עוד) • לביטול לחץ');
  },
  true
);

btnHideSource.addEventListener('click', (e) => {
  e.stopPropagation();
  if (isPrinting || !currentDoc || sourceHidden) return;
  pushUndoSnapshot();
  sourceHidden = true;
  renderSourceVisibility();
  clampPlacedStampsToLayer();
  persistDoc();
  showUndoTooltip('מקור המידע הוסתר לפני השמירה • לביטול לחץ');
});

btnToastUndo.addEventListener('click', () => {
  undoLastAction();
});

btnRemoveSelected.addEventListener('mousedown', (e) => {
  e.preventDefault();
});

btnEditText.addEventListener('mousedown', (e) => {
  e.preventDefault();
});

btnEditText.addEventListener('click', () => {
  setTextEditMode(!textEditMode);
});

function onEditBeforeInput(e) {
  if (!textEditMode) return;
  if (e.inputType === 'historyUndo' || e.inputType === 'historyRedo') {
    e.preventDefault();
    if (e.inputType === 'historyUndo') undoLastAction();
    return;
  }
  const now = Date.now();
  if (!editBurstOpen || now - lastEditInputAt > EDIT_BURST_GAP_MS) {
    pushUndoSnapshot();
    editBurstOpen = true;
  }
  lastEditInputAt = now;
}

docBody.addEventListener('beforeinput', onEditBeforeInput);
docTitle.addEventListener('beforeinput', onEditBeforeInput);

docTitle.addEventListener('keydown', (e) => {
  if (textEditMode && e.key === 'Enter') e.preventDefault();
});

docTitle.addEventListener('input', () => {
  if (!textEditMode || !currentDoc) return;
  currentDoc.title = docTitle.textContent.replace(/\s+/g, ' ').trim();
  document.title = suggestedPdfFileName();
  if (editPersistTimer) clearTimeout(editPersistTimer);
  editPersistTimer = setTimeout(() => {
    editPersistTimer = null;
    persistDoc();
  }, 500);
});

docTitle.addEventListener('mousedown', () => {
  if (textEditMode) editBurstOpen = false;
});

docBody.addEventListener('input', () => {
  if (!textEditMode) return;
  updateStatsPill();
  if (editPersistTimer) clearTimeout(editPersistTimer);
  editPersistTimer = setTimeout(() => {
    editPersistTimer = null;
    persistDoc();
  }, 500);
});

function onEditPaste(e) {
  if (!textEditMode) return;
  e.preventDefault();
  let text = (e.clipboardData && e.clipboardData.getData('text/plain')) || '';
  if (e.currentTarget === docTitle) text = text.replace(/\s+/g, ' ');
  if (text) document.execCommand('insertText', false, text);
}
docBody.addEventListener('paste', onEditPaste);
docTitle.addEventListener('paste', onEditPaste);

docBody.addEventListener('mousedown', () => {
  if (textEditMode) editBurstOpen = false;
});

fmtGroup.addEventListener('mousedown', (e) => {
  e.preventDefault();
});

fmtGroup.addEventListener('click', (e) => {
  const btn = e.target.closest('.fmt-btn');
  if (!btn || btn.disabled) return;
  if (btn.id === 'btnFmtBold') {
    applyTextFormat('bold');
  } else if (btn.id === 'btnFmtClear') {
    applyTextFormat('marker', 'transparent');
  } else {
    applyTextFormat('marker', btn.dataset.marker);
  }
});

btnRemoveSelected.addEventListener('click', () => {
  removeSelectedContent();
});

docBody.addEventListener('click', (e) => {
  if (activeStampToPlace) return;
  const img = e.target && e.target.closest ? e.target.closest('img') : null;
  if (img && docBody.contains(img)) {
    e.preventDefault();
    const wasSelected = selectedElement === img;
    clearSelectionState();
    if (!wasSelected) {
      const sel = window.getSelection();
      if (sel) sel.removeAllRanges();
      selectedElement = img;
      img.classList.add('selected-for-removal');
    }
    updateRemoveButtonState();
    return;
  }
  clearSelectionState();
  updateRemoveButtonState();
});

docMeta.addEventListener('click', (e) => {
  if (activeStampToPlace || textEditMode) return;
  const sel = window.getSelection();
  if (sel && !sel.isCollapsed) return;
  const wasSelected = selectedElement === docMeta;
  clearSelectionState();
  if (!wasSelected) {
    selectedElement = docMeta;
    docMeta.classList.add('selected-for-removal');
  }
  updateRemoveButtonState();
});

document.addEventListener('click', (e) => {
  if (e.target === btnRemoveSelected || btnRemoveSelected.contains(e.target)) return;
  if (docBody.contains(e.target) || stampsLayer.contains(e.target) || docMeta.contains(e.target)) return;
  if (selectedElement || selectedStampId) {
    clearSelectionState();
    updateRemoveButtonState();
  }
});

document.addEventListener('selectionchange', () => {
  if (activeStampToPlace) return;
  const activeRange = getActiveBodyRange();
  if (activeRange && (selectedElement || selectedStampId)) {
    clearSelectionState();
  }
  updateRemoveButtonState();
});

document.addEventListener('keydown', (e) => {
  const target = e.target;
  const isTypingField =
    target &&
    (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

  if (e.key === 'Escape') {
    if (stampModal.classList.contains('open')) {
      if (isTypingField) {
        target.blur();
        return;
      }
      requestCloseStampModal();
      return;
    }
    if (activeStampToPlace) {
      exitPlacementMode();
      return;
    }
  }

  const isUndoKey =
    (e.ctrlKey || e.metaKey) &&
    !e.shiftKey &&
    !e.altKey &&
    (e.code === 'KeyZ' || (e.key && (e.key.toLowerCase() === 'z' || e.key === 'ז')));

  if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.code === 'KeyP' || (e.key && e.key.toLowerCase() === 'p'))) {
    e.preventDefault();
    btnPrintPdf.click();
    return;
  }

  const isEditingDoc = textEditMode && target && (docBody.contains(target) || docTitle.contains(target));
  if (isUndoKey && (!isTypingField || isEditingDoc)) {
    if (undoStack.length > 0) {
      e.preventDefault();
      undoLastAction();
    }
    return;
  }

  if (
    (e.key === 'Delete' || e.key === 'Backspace') &&
    !isTypingField &&
    ((selectedElement && docBody.contains(selectedElement)) || selectedStampId)
  ) {
    e.preventDefault();
    removeSelectedContent();
  }
});

/* ==================== FIND & APPLY ==================== */

let findMatches = [];
let findIndex = -1;
let findScope = 'current';
let findRefreshTimer = null;
const supportsHighlights = typeof CSS !== 'undefined' && CSS.highlights && typeof Highlight !== 'undefined';

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function computeFindMatches() {
  const query = findInput.value.trim();
  if (!query || !currentDoc) return [];
  const walker = document.createTreeWalker(docBody, NodeFilter.SHOW_TEXT);
  const nodes = [];
  let text = '';
  let n;
  while ((n = walker.nextNode())) {
    nodes.push({ node: n, start: text.length });
    text += n.data;
  }
  const core = escapeRegExp(query).replace(/\s+/g, '\\s+');
  const pattern = findWholeWord.checked ? `(?<![\\p{L}\\p{N}])${core}(?![\\p{L}\\p{N}])` : core;
  const re = new RegExp(pattern, 'giu');
  const locate = (pos, isEnd) => {
    for (let i = 0; i < nodes.length; i++) {
      const { node, start } = nodes[i];
      const end = start + node.data.length;
      if (isEnd ? pos > start && pos <= end : pos >= start && pos < end) {
        return { node, offset: pos - start };
      }
    }
    return null;
  };
  const ranges = [];
  let m;
  while ((m = re.exec(text))) {
    if (!m[0].length) {
      re.lastIndex++;
      continue;
    }
    const a = locate(m.index, false);
    const b = locate(m.index + m[0].length, true);
    if (!a || !b) continue;
    const r = document.createRange();
    r.setStart(a.node, a.offset);
    r.setEnd(b.node, b.offset);
    ranges.push(r);
  }
  return ranges;
}

function paintFindHighlights() {
  if (!supportsHighlights) return;
  CSS.highlights.delete('pc-find');
  CSS.highlights.delete('pc-find-current');
  if (findBar.hidden || isPrinting || findMatches.length === 0) return;
  CSS.highlights.set('pc-find', new Highlight(...findMatches));
  if (findIndex >= 0) CSS.highlights.set('pc-find-current', new Highlight(findMatches[findIndex]));
}

function updateFindUi() {
  const total = findMatches.length;
  if (!findInput.value.trim()) {
    findCount.textContent = '—';
  } else {
    findCount.textContent = total ? `${findIndex + 1}/${total}` : 'לא נמצא';
  }
  const none = total === 0;
  btnFindPrev.disabled = none;
  btnFindNext.disabled = none;
  btnFindReplace.disabled = none;
  findFmtGroup.querySelectorAll('.fmt-btn').forEach((b) => {
    b.disabled = none;
  });
  findScopeGroup.querySelectorAll('.find-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.scope === findScope);
  });
  btnFindReplace.textContent = findScope === 'all' && total > 1 ? `החלף הכול (${total})` : 'החלף';
  paintFindHighlights();
}

function refreshFind(resetIndex) {
  findMatches = computeFindMatches();
  if (findMatches.length === 0) {
    findIndex = -1;
  } else if (resetIndex || findIndex < 0) {
    findIndex = 0;
  } else if (findIndex >= findMatches.length) {
    findIndex = findMatches.length - 1;
  }
  updateFindUi();
}

function scheduleFindRefresh() {
  if (findBar.hidden) return;
  if (findRefreshTimer) clearTimeout(findRefreshTimer);
  findRefreshTimer = setTimeout(() => {
    findRefreshTimer = null;
    refreshFind(false);
  }, 120);
}

function scrollToFindMatch() {
  const r = findMatches[findIndex];
  if (!r) return;
  const rect = r.getBoundingClientRect();
  if (rect.top < 120 || rect.bottom > window.innerHeight - 40) {
    window.scrollBy({ top: rect.top - window.innerHeight / 2, behavior: 'smooth' });
  }
}

function goToFindMatch(step) {
  if (findMatches.length === 0) return;
  findIndex = (findIndex + step + findMatches.length) % findMatches.length;
  updateFindUi();
  scrollToFindMatch();
}

function openFindBar() {
  if (isPrinting || !currentDoc) return;
  findBar.hidden = false;
  btnFind.classList.add('active');
  const sel = window.getSelection();
  const selText = sel && !sel.isCollapsed && getActiveBodyRange() ? sel.toString().trim() : '';
  if (selText && selText.length <= 80) findInput.value = selText;
  findInput.focus();
  findInput.select();
  refreshFind(true);
}

function closeFindBar() {
  findBar.hidden = true;
  btnFind.classList.remove('active');
  findMatches = [];
  findIndex = -1;
  paintFindHighlights();
}

function findTargets() {
  if (findMatches.length === 0) return [];
  return findScope === 'all' ? [...findMatches] : [findMatches[findIndex]];
}

function findTargetIndexes() {
  if (findMatches.length === 0) return [];
  return findScope === 'all' ? findMatches.map((_, i) => i) : [findIndex];
}

function applyFormatToMatches(indexes, kind, value) {
  if (isPrinting || !currentDoc || indexes.length === 0) return;
  pushUndoSnapshot();
  const sel = window.getSelection();
  docBody.contentEditable = 'true';
  document.execCommand('styleWithCSS', false, true);
  let targetBold = null;
  for (const idx of indexes) {
    const range = computeFindMatches()[idx];
    if (!range) continue;
    sel.removeAllRanges();
    sel.addRange(range);
    if (kind === 'bold') {
      const isBold = document.queryCommandState('bold');
      if (targetBold === null) targetBold = !isBold;
      if (isBold !== targetBold) document.execCommand('bold', false, null);
    } else {
      document.execCommand('hiliteColor', false, value);
    }
  }
  sel.removeAllRanges();
  if (!textEditMode) docBody.removeAttribute('contenteditable');
  persistDoc();
  updateRemoveButtonState();
  refreshFind(false);
  const count = indexes.length;
  const what = kind === 'bold' ? 'ההדגשה עודכנה' : value === 'transparent' ? 'המרקר הוסר' : 'המרקר הוחל';
  showUndoTooltip(`${what} (${count} ${count === 1 ? 'מופע' : 'מופעים'}) • לביטול לחץ`);
}

function replaceFindTargets() {
  const ranges = findTargets();
  if (isPrinting || !currentDoc || ranges.length === 0) return;
  const replacement = findReplaceInput.value;
  pushUndoSnapshot();
  const after = document.createRange();
  for (let i = ranges.length - 1; i >= 0; i--) {
    const r = ranges[i];
    r.deleteContents();
    if (replacement) {
      const node = document.createTextNode(replacement);
      r.insertNode(node);
      if (i === ranges.length - 1) after.setStartAfter(node);
    } else if (i === ranges.length - 1) {
      after.setStart(r.startContainer, r.startOffset);
    }
  }
  after.collapse(true);
  docBody.normalize();
  if (!replacement) reflowAndCleanDocument();
  clampPlacedStampsToLayer();
  updateStatsPill();
  persistDoc();
  updateRemoveButtonState();
  const count = ranges.length;
  if (findScope === 'current' && findIndex >= 0) {
    findMatches = computeFindMatches();
    const nextIdx = findMatches.findIndex((m) => m.compareBoundaryPoints(Range.START_TO_START, after) >= 0);
    findIndex = findMatches.length ? (nextIdx >= 0 ? nextIdx : 0) : -1;
    updateFindUi();
    scrollToFindMatch();
  } else {
    refreshFind(true);
  }
  showUndoTooltip(`הוחלפו ${count} ${count === 1 ? 'מופע' : 'מופעים'} • לביטול לחץ`);
}

btnFind.addEventListener('mousedown', (e) => {
  e.preventDefault();
});
btnFind.addEventListener('click', () => {
  if (findBar.hidden) openFindBar();
  else closeFindBar();
});
btnFindClose.addEventListener('click', closeFindBar);
findInput.addEventListener('input', () => refreshFind(true));
findWholeWord.addEventListener('change', () => refreshFind(true));
btnFindNext.addEventListener('click', () => goToFindMatch(1));
btnFindPrev.addEventListener('click', () => goToFindMatch(-1));
findScopeGroup.addEventListener('click', (e) => {
  const btn = e.target.closest('.find-btn');
  if (!btn) return;
  findScope = btn.dataset.scope;
  updateFindUi();
});
findFmtGroup.addEventListener('click', (e) => {
  const btn = e.target.closest('.fmt-btn');
  if (!btn || btn.disabled) return;
  applyFormatToMatches(findTargetIndexes(), btn.dataset.act, btn.dataset.marker);
});
btnFindReplace.addEventListener('click', replaceFindTargets);
[findInput, findReplaceInput].forEach((inp) => {
  inp.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeFindBar();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (inp === findReplaceInput) replaceFindTargets();
      else goToFindMatch(e.shiftKey ? -1 : 1);
    }
  });
});
new MutationObserver(scheduleFindRefresh).observe(docBody, { childList: true, subtree: true, characterData: true });

let titleBeforePrint = null;

function suggestedPdfFileName() {
  const raw = (docTitle.textContent || (currentDoc && currentDoc.title) || '').trim();
  const name = raw
    .replace(/(\p{Script=Hebrew})"(?=\p{Script=Hebrew})/gu, '$1\u05F4')
    .replace(/(\p{Script=Hebrew})'/gu, '$1\u05F3')
    .replace(/[\\/:*?"<>|#%&{}~`'$!@+=;,\[\]\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u201c\u201d\u201e\u2018\u2019]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+|[.\s]+$/g, '')
    .slice(0, 120)
    .trim();
  return name || 'מסמך';
}

async function copyPdfFileName() {
  const name = suggestedPdfFileName();
  let ok = false;
  try {
    await navigator.clipboard.writeText(name);
    ok = true;
  } catch (err) {
    const ta = document.createElement('textarea');
    ta.value = name;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      ok = document.execCommand('copy');
    } catch (e2) {
      ok = false;
    }
    ta.remove();
  }
  return { ok, name };
}

btnCopyName.addEventListener('mouseenter', () => {
  btnCopyName.title = `העתק ללוח: «${suggestedPdfFileName()}» — להדבקה בחלון השמירה עם Ctrl+V`;
});

btnCopyName.addEventListener('click', async () => {
  const { ok, name } = await copyPdfFileName();
  showUndoTooltip(ok ? `שם הקובץ הועתק ללוח: «${name}» • בחלון השמירה הדבק עם Ctrl+V` : 'לא ניתן להעתיק ללוח בדפדפן זה', false);
});

btnPrintPdf.addEventListener('click', async () => {
  if (activeStampToPlace) {
    const go = confirm('מצב הטבעת חותמת עדיין פעיל.\n\nאישור — סיים את ההטבעה והמשך לשמירה (החותמות שכבר הוטבעו יישמרו במקומן).\nביטול — חזור להטבעה.');
    if (!go) return;
  }
  if (stampEditorHasUnsaved()) {
    requestCloseStampModal();
  }
  exitPlacementMode();
  const copied = await copyPdfFileName();
  if (copied.ok) {
    showUndoTooltip(`שם הקובץ הועתק ללוח: «${copied.name}» • אם חלון השמירה לא הציע אותו — הדבק עם Ctrl+V`, false);
  }
  closeStampModal();
  clearSelectionState();
  const sel = window.getSelection();
  if (sel) sel.removeAllRanges();
  if (titleBeforePrint === null) titleBeforePrint = document.title;
  document.title = suggestedPdfFileName();
  setTimeout(() => window.print(), copied.ok ? 900 : 0);
});

window.addEventListener('beforeprint', () => {
  if (supportsHighlights) CSS.highlights.clear();
  if (textEditMode) setTextEditMode(false);
  isPrinting = true;
  if (titleBeforePrint === null) titleBeforePrint = document.title;
  document.title = suggestedPdfFileName();
  exitPlacementMode();
  closeStampModal();
  clearSelectionState();
  hideUndoTooltip();
  updateRemoveButtonState();
});

window.addEventListener('afterprint', () => {
  isPrinting = false;
  paintFindHighlights();
  if (titleBeforePrint !== null) {
    document.title = titleBeforePrint;
    titleBeforePrint = null;
  }
  updateRemoveButtonState();
});

if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'local' && changes.savedStamps && Array.isArray(changes.savedStamps.newValue)) {
      savedStamps = cloneStamps(changes.savedStamps.newValue);
      if (stampModal.classList.contains('open')) {
        renderSavedStampsList();
      }
    }
  });
}

chrome.storage.local.get(['lastCleanedDoc', 'savedStamps', 'lastUsedStamp'], ({ lastCleanedDoc, savedStamps: storedStamps, lastUsedStamp: storedLastUsed }) => {
  if (storedLastUsed && typeof storedLastUsed === 'object') lastUsedStamp = cloneStamp(storedLastUsed);
  savedStamps = Array.isArray(storedStamps)
    ? cloneStamps(storedStamps)
    : cloneStamps(DEFAULT_SAVED_STAMPS);

  if (!lastCleanedDoc) {
    docTitle.textContent = 'לא נמצא מסמך להצגה';
    docBody.textContent = 'לחץ על סמל התוסף בדף אינטרנט ובחר "סדר וצור PDF נקי".';
    docSourceFooter.classList.add('hidden');
    updateRemoveButtonState();
    return;
  }

  currentDoc = { ...lastCleanedDoc };
  if (!currentDoc.originalTitle) currentDoc.originalTitle = currentDoc.title;
  sourceHidden = Boolean(currentDoc.sourceHidden);
  metaHidden = Boolean(currentDoc.metaHidden);
  placedStamps = cloneStamps(currentDoc.placedStamps);

  a4Page.setAttribute('dir', currentDoc.dir || 'rtl');
  docTitle.textContent = currentDoc.title;
  document.title = suggestedPdfFileName();
  docBody.innerHTML = currentDoc.cleanedHtml;
  docBody.querySelectorAll('[contenteditable]').forEach((el) => el.removeAttribute('contenteditable'));

  const opts = currentDoc.options || {};
  copyrightBar.style.display = opts.includeCopyright === false ? 'none' : 'block';
  applyDensity(opts.density || 'balanced');

  renderSourceVisibility();
  renderPlacedStamps();
  updateStatsPill();
  updateRemoveButtonState();
});
