// Runs before preview.js inside the Android app: maps the add-on's chrome.* / print / clipboard APIs to the native AndroidBridge.
(function () {
  const bridge = window.AndroidBridge;
  const keyList = (keys) => {
    if (keys == null) return [];
    if (typeof keys === 'string') return [keys];
    if (Array.isArray(keys)) return keys;
    return Object.keys(keys);
  };

  const local = {
    get(keys, cb) {
      const out = {};
      keyList(keys).forEach((k) => {
        const raw = bridge.storageGet(k);
        if (raw) {
          try { out[k] = JSON.parse(raw); } catch (e) { /* ignore corrupt entry */ }
        } else if (keys && typeof keys === 'object' && !Array.isArray(keys)) {
          out[k] = keys[k];
        }
      });
      if (cb) setTimeout(() => cb(out), 0);
      return Promise.resolve(out);
    },
    set(obj, cb) {
      let ok = true;
      Object.keys(obj || {}).forEach((k) => {
        if (!bridge.storageSet(k, JSON.stringify(obj[k]))) ok = false;
      });
      window.chrome.runtime.lastError = ok ? undefined : { message: 'האחסון במכשיר מלא' };
      if (cb) setTimeout(() => { cb(); window.chrome.runtime.lastError = undefined; }, 0);
      return Promise.resolve();
    }
  };

  window.chrome = {
    storage: { local, onChanged: { addListener() {} } },
    runtime: { lastError: undefined }
  };

  try {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: (text) => { bridge.copyText(String(text)); return Promise.resolve(); } }
    });
  } catch (e) { /* keep default */ }

  window.print = function () {
    window.dispatchEvent(new Event('beforeprint'));
    setTimeout(() => bridge.savePdf(document.title || ''), 250);
  };
  window.__androidAfterPrint = () => window.dispatchEvent(new Event('afterprint'));
})();
