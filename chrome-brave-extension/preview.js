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
const btnPrintPdf = document.getElementById('btnPrintPdf');
const densityBtns = Array.from(document.querySelectorAll('.density-btn'));

const stampPlacementBanner = document.getElementById('stampPlacementBanner');
const btnCancelPlace = document.getElementById('btnCancelPlace');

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
let sourceHidden = false;
let placedStamps = [];
let savedStamps = [];
let activeStampToPlace = null;
let editingStampId = null;
let suppressNextPlacementClick = false;
let toastTimer = null;

let editorStyle = {
  color: '#B91C1C',
  shape: 'double',
  size: 'md',
  angle: -6
};

const undoStack = [];
const MAX_UNDO = 40;

function cloneStamps(list) {
  return (list || []).map((s) => ({ ...s, lines: [...(s.lines || [])] }));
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
  currentDoc.sourceHidden = sourceHidden;
  currentDoc.placedStamps = cloneStamps(placedStamps);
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

function updateSavedStampsStorage(mutator) {
  if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) {
    savedStamps = mutator(cloneStamps(savedStamps));
    renderSavedStampsList();
    return;
  }
  chrome.storage.local.get('savedStamps', ({ savedStamps: latest }) => {
    const base = Array.isArray(latest) ? cloneStamps(latest) : cloneStamps(savedStamps);
    savedStamps = mutator(base);
    chrome.storage.local.set({ savedStamps: cloneStamps(savedStamps) });
    renderSavedStampsList();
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
  undoStack.push({
    html: docBody.innerHTML,
    removedCount: currentDoc.removedCount || 0,
    sourceHidden,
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
  btnRemoveSelected.disabled = !(hasImg || hasStamp || Boolean(activeRange));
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

  if (!hasStamp && !hasImg && !range) {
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
  clearSelectionState();
  const sel = window.getSelection();
  if (sel) sel.removeAllRanges();
  savedRange = null;

  docBody.innerHTML = prev.html;
  docBody.querySelectorAll('.selected-for-removal').forEach((el) => {
    el.classList.remove('selected-for-removal');
  });
  currentDoc.removedCount = prev.removedCount;
  sourceHidden = Boolean(prev.sourceHidden);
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

function updateStampPreview() {
  const lines = getEditorLines();
  stampLivePreview.textContent = lines.length > 0 ? lines.join('\n') : 'שורה 1 לדוגמה';
  stampLivePreview.className = `placed-stamp shape-${editorStyle.shape} size-${editorStyle.size}`;
  stampLivePreview.style.color = editorStyle.color;
  stampLivePreview.style.transform = `rotate(${editorStyle.angle}deg)`;
}

function syncEditorStyleControls() {
  stampColorGroup.querySelectorAll('.color-swatch').forEach((b) => {
    b.classList.toggle('active', b.dataset.color === editorStyle.color);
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

function loadStampIntoEditor(stamp) {
  editingStampId = stamp ? stamp.id : null;
  const lines = stamp ? stamp.lines || [] : [];
  stampLineInputs.forEach((inp, idx) => {
    inp.value = lines[idx] || '';
  });
  editorStyle = stamp
    ? {
        color: stamp.color || '#B91C1C',
        shape: stamp.shape || 'double',
        size: stamp.size || 'md',
        angle: Number(stamp.angle || 0)
      }
    : { color: '#B91C1C', shape: 'double', size: 'md', angle: -6 };
  syncEditorStyleControls();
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
    meta.textContent = (st.lines || []).join(' • ');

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
  if (lines.length === 0) {
    stampLineInputs[0].focus();
    return null;
  }
  const stampObj = {
    id: editingStampId || `stamp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    lines,
    color: editorStyle.color,
    shape: editorStyle.shape,
    size: editorStyle.size,
    angle: Number(editorStyle.angle)
  };
  editingStampId = null;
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
}

function closeStampModal() {
  editingStampId = null;
  stampModal.classList.remove('open');
}

function enterPlacementMode(stamp) {
  activeStampToPlace = { ...stamp, lines: [...(stamp.lines || [])] };
  clearSelectionState();
  const sel = window.getSelection();
  if (sel) sel.removeAllRanges();
  a4Page.classList.add('stamp-placement-mode');
  stampPlacementBanner.classList.add('visible');
  btnStamp.classList.add('placing');
  updateRemoveButtonState();
}

function exitPlacementMode() {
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

    const textNode = document.createElement('span');
    textNode.textContent = (st.lines || []).join('\n');
    el.appendChild(textNode);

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
    openStampModal();
  }
});

btnCancelPlace.addEventListener('click', exitPlacementMode);
btnCloseStampModal.addEventListener('click', closeStampModal);
stampModal.addEventListener('click', (e) => {
  if (e.target === stampModal) closeStampModal();
});

stampLineInputs.forEach((inp) => {
  inp.addEventListener('input', updateStampPreview);
});

stampColorGroup.addEventListener('click', (e) => {
  const btn = e.target.closest('.color-swatch');
  if (!btn) return;
  editorStyle.color = btn.dataset.color;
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
      id: `placed-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      lines: [...activeStampToPlace.lines],
      color: activeStampToPlace.color,
      shape: activeStampToPlace.shape,
      size: activeStampToPlace.size,
      angle: activeStampToPlace.angle,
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

document.addEventListener('click', (e) => {
  if (e.target === btnRemoveSelected || btnRemoveSelected.contains(e.target)) return;
  if (docBody.contains(e.target) || stampsLayer.contains(e.target)) return;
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
      closeStampModal();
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

  if (isUndoKey && !isTypingField) {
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

let titleBeforePrint = null;

function suggestedPdfFileName() {
  const raw = (docTitle.textContent || (currentDoc && currentDoc.title) || '').trim();
  const name = raw
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+|[.\s]+$/g, '')
    .slice(0, 120)
    .trim();
  return name || 'מסמך';
}

btnPrintPdf.addEventListener('click', () => {
  exitPlacementMode();
  closeStampModal();
  clearSelectionState();
  hideUndoTooltip();
  const sel = window.getSelection();
  if (sel) sel.removeAllRanges();
  if (titleBeforePrint === null) titleBeforePrint = document.title;
  document.title = suggestedPdfFileName();
  window.print();
});

window.addEventListener('beforeprint', () => {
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

chrome.storage.local.get(['lastCleanedDoc', 'savedStamps'], ({ lastCleanedDoc, savedStamps: storedStamps }) => {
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
  sourceHidden = Boolean(currentDoc.sourceHidden);
  placedStamps = cloneStamps(currentDoc.placedStamps);

  document.title = `${currentDoc.title} — PDF נקי`;
  a4Page.setAttribute('dir', currentDoc.dir || 'rtl');
  docTitle.textContent = currentDoc.title;
  docBody.innerHTML = currentDoc.cleanedHtml;

  const opts = currentDoc.options || {};
  copyrightBar.style.display = opts.includeCopyright === false ? 'none' : 'block';
  applyDensity(opts.density || 'balanced');

  renderSourceVisibility();
  renderPlacedStamps();
  updateStatsPill();
  updateRemoveButtonState();
});
