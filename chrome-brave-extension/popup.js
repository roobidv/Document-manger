const densityButtons = Array.from(document.querySelectorAll('.density-btn'));
const cbStripLinks = document.getElementById('cbStripLinks');
const cbIncludeImages = document.getElementById('cbIncludeImages');
const cbIncludeCopyright = document.getElementById('cbIncludeCopyright');
const btnCleanPdf = document.getElementById('btnCleanPdf');
const statusText = document.getElementById('statusText');

let selectedDensity = 'balanced';

function setDensity(density) {
  selectedDensity = density;
  densityButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.density === density);
  });
}

chrome.storage.local.get(
  {
    density: 'balanced',
    stripLinks: true,
    includeImages: true,
    includeCopyright: true
  },
  (prefs) => {
    setDensity(prefs.density);
    cbStripLinks.checked = prefs.stripLinks;
    cbIncludeImages.checked = prefs.includeImages;
    cbIncludeCopyright.checked = prefs.includeCopyright;
  }
);

function savePrefs() {
  chrome.storage.local.set({
    density: selectedDensity,
    stripLinks: cbStripLinks.checked,
    includeImages: cbIncludeImages.checked,
    includeCopyright: cbIncludeCopyright.checked
  });
}

densityButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    setDensity(btn.dataset.density);
    savePrefs();
  });
});

[cbStripLinks, cbIncludeImages, cbIncludeCopyright].forEach((el) => {
  el.addEventListener('change', savePrefs);
});

btnCleanPdf.addEventListener('click', async () => {
  statusText.className = 'status';
  statusText.textContent = 'מנקה פרסומות, ריבועים שחורים ולינקים...';
  btnCleanPdf.disabled = true;

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id) {
      throw new Error('לא נמצאה לשונית פעילה.');
    }
    if (!tab.url || /^(chrome|brave|edge|about|chrome-extension):/i.test(tab.url)) {
      throw new Error('לא ניתן לנקות דפי מערכת של הדפדפן. פתח אתר אינטרנט ונסה שוב.');
    }

    const options = {
      density: selectedDensity,
      stripLinks: cbStripLinks.checked,
      includeImages: cbIncludeImages.checked,
      includeCopyright: cbIncludeCopyright.checked
    };

    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['cleaner.js']
    });

    const extractResults = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (opts) => window.__roobiDocManagerClean(opts),
      args: [options]
    });

    const payload = extractResults && extractResults[0] ? extractResults[0].result : null;
    if (!payload || !payload.cleanedHtml) {
      throw new Error('לא נמצא תוכן לקריאה בדף זה.');
    }

    await chrome.storage.local.set({
      lastCleanedDoc: {
        ...payload,
        docId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        options
      }
    });

    chrome.tabs.create({ url: chrome.runtime.getURL('preview.html') });
    window.close();
  } catch (err) {
    statusText.className = 'status error';
    statusText.textContent = err && err.message ? err.message : 'שגיאה בניקוי הדף.';
    btnCleanPdf.disabled = false;
  }
});
