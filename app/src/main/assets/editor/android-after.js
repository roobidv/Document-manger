// Runs after preview.js inside the Android app: touch support, an on-screen undo button and phone-sized controls.
(function () {
  // The PDF name is applied natively, so the print flow does not need the clipboard copy and its Ctrl+V hint.
  window.copyPdfFileName = async () => ({ ok: false, name: suggestedPdfFileName() });

  const style = document.createElement('style');
  style.textContent = `
    .toolbar { padding: 12px 16px !important; }
    .toolbar-brand strong { font-size: 24px !important; }
    .toolbar-brand span { display: none; }
    #btnCopyName { display: none !important; }
    .toolbar-controls { gap: 10px !important; }
    .toolbar button, .find-btn, .btn-cancel-place, .btn-toast-undo {
      font-size: 22px !important; padding: 12px 18px !important; min-height: 54px; border-radius: 12px !important;
    }
    .fmt-btn { width: 54px !important; height: 54px !important; min-height: 54px; font-size: 26px !important; padding: 0 !important; }
    .fmt-btn.fmt-clear { width: auto !important; padding: 0 14px !important; }
    .find-bar { gap: 10px !important; padding: 12px !important; }
    .find-bar input[type="text"] { font-size: 22px !important; padding: 10px 12px !important; min-width: 240px; }
    .find-count, .find-label, .find-check { font-size: 20px !important; }
    .find-check input { width: 26px; height: 26px; }
    #stampPlacementBanner { font-size: 22px !important; padding: 12px 16px !important; }
    #undoTooltip { font-size: 22px !important; padding: 14px 20px !important; }
    #undoTooltip kbd { display: none; }
    .modal-card { width: 96vw !important; max-width: 860px !important; max-height: 94vh !important; font-size: 20px; }
    .modal-header h2 { font-size: 26px !important; }
    .btn-modal-close { font-size: 30px !important; width: 54px !important; height: 54px !important; }
    .field-label { font-size: 20px !important; }
    .lines-grid input[type="text"] { font-size: 22px !important; padding: 10px 12px !important; }
    .line-row input[type="color"] { width: 50px !important; height: 50px !important; }
    .line-btn, .line-btn.line-bold { font-size: 20px !important; min-width: 48px; min-height: 48px; }
    .line-scale { font-size: 18px !important; }
    .color-swatch { width: 44px !important; height: 44px !important; }
    .custom-color { width: 44px !important; height: 44px !important; }
    .style-chip { font-size: 20px !important; padding: 10px 14px !important; min-height: 48px; }
    .btn-save-place, .btn-save-only { font-size: 22px !important; padding: 14px 22px !important; }
    #androidUndo {
      position: fixed; left: 22px; bottom: 26px; z-index: 400;
      font: 700 34px/1 sans-serif; padding: 22px 34px; border: 0; border-radius: 999px;
      background: #1E3A8A; color: #fff; box-shadow: 0 6px 18px rgba(0,0,0,.35);
    }
    #androidUndo:disabled { opacity: .35; }
    @media print { #androidUndo { display: none !important; } }
  `;
  document.head.appendChild(style);

  const undoBtn = document.createElement('button');
  undoBtn.type = 'button';
  undoBtn.id = 'androidUndo';
  undoBtn.textContent = '↶ בטל';
  undoBtn.title = 'בטל את הפעולה האחרונה';
  document.body.appendChild(undoBtn);
  const refreshUndo = () => { undoBtn.disabled = undoStack.length === 0; };
  setInterval(refreshUndo, 400);

  // Toolbar buttons: act on touchend without letting the tap clear the current text selection.
  let pressed = null;
  const isToolbarButton = (el) => el && el.closest && el.closest('#androidUndo, .toolbar button, .fmt-btn, #btnToastUndo, .stamp-placement-banner button');
  document.addEventListener('touchstart', (e) => {
    const btn = isToolbarButton(e.target);
    if (!btn || btn.disabled) return;
    e.preventDefault();
    pressed = btn;
  }, { capture: true, passive: false });
  document.addEventListener('touchend', (e) => {
    if (!pressed) return;
    const btn = pressed;
    pressed = null;
    const t = e.changedTouches[0];
    const under = t && document.elementFromPoint(t.clientX, t.clientY);
    if (!under || !btn.contains(under) || btn.disabled) return;
    e.preventDefault();
    if (btn.id === 'androidUndo') {
      undoLastAction();
      refreshUndo();
      return;
    }
    btn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    btn.click();
  }, { capture: true, passive: false });
  undoBtn.addEventListener('click', () => { undoLastAction(); refreshUndo(); });

  // Stamps: translate a touch drag into the mouse events preview.js listens to.
  let dragging = false;
  const mouse = (type, t, target) => (target || document).dispatchEvent(new MouseEvent(type, {
    bubbles: true, cancelable: true, clientX: t.clientX, clientY: t.clientY, button: 0
  }));
  document.addEventListener('touchstart', (e) => {
    const stamp = e.target.closest && e.target.closest('#stampsLayer .placed-stamp');
    if (!stamp || e.target.closest('.stamp-delete-x') || e.touches.length !== 1) return;
    e.preventDefault();
    dragging = true;
    mouse('mousedown', e.touches[0], stamp);
  }, { capture: true, passive: false });
  document.addEventListener('touchmove', (e) => {
    if (!dragging) return;
    e.preventDefault();
    mouse('mousemove', e.touches[0]);
  }, { capture: true, passive: false });
  document.addEventListener('touchend', (e) => {
    if (!dragging) return;
    dragging = false;
    mouse('mouseup', e.changedTouches[0]);
  }, { capture: true, passive: false });
})();
