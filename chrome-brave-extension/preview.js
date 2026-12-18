const a4Page = document.getElementById('a4Page');
const copyrightBar = document.getElementById('copyrightBar');
const docTitle = document.getElementById('docTitle');
const docMeta = document.getElementById('docMeta');
const docBody = document.getElementById('docBody');
const statsPill = document.getElementById('statsPill');
const btnPrintPdf = document.getElementById('btnPrintPdf');
const densityBtns = Array.from(document.querySelectorAll('.density-btn'));

function applyDensity(density) {
  a4Page.classList.remove('density-compact', 'density-balanced', 'density-comfortable');
  a4Page.classList.add(`density-${density}`);
  densityBtns.forEach((b) => {
    b.classList.toggle('active', b.dataset.density === density);
  });
}

densityBtns.forEach((b) => {
  b.addEventListener('click', () => applyDensity(b.dataset.density));
});

btnPrintPdf.addEventListener('click', () => {
  window.print();
});

chrome.storage.local.get('lastCleanedDoc', ({ lastCleanedDoc }) => {
  if (!lastCleanedDoc) {
    docTitle.textContent = 'לא נמצא מסמך להצגה';
    docBody.textContent = 'לחץ על סמל התוסף בדף אינטרנט ובחר "סדר וצור PDF נקי".';
    return;
  }

  document.title = `${lastCleanedDoc.title} — PDF נקי`;
  a4Page.setAttribute('dir', lastCleanedDoc.dir || 'rtl');
  docTitle.textContent = lastCleanedDoc.title;
  docMeta.textContent = `מקור: ${lastCleanedDoc.domain} • תאריך: ${lastCleanedDoc.dateStr} • ${lastCleanedDoc.sourceUrl}`;
  docBody.innerHTML = lastCleanedDoc.cleanedHtml;

  const opts = lastCleanedDoc.options || {};
  copyrightBar.style.display = opts.includeCopyright === false ? 'none' : 'block';
  applyDensity(opts.density || 'balanced');

  statsPill.textContent = `הוסרו ${lastCleanedDoc.removedCount || 0} רכיבי פרסום/בלגן • ${lastCleanedDoc.wordCount || 0} מילים`;
});
