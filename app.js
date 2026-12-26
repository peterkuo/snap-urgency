'use strict';

(() => {
  const el = id => document.getElementById(id);
  const LANG_KEY = 'snap-urgency.language';
  const PREFS_KEY = 'snap-urgency.prefs';
  const STATS_KEY = 'snap-urgency.stats';
  const PUBLIC_URL = 'https://peterkuo.github.io/snap-urgency/';

  // Global error escape hatch — never leave users with a dead blank screen.
  function showFatalBanner() {
    const banner = el('errorBanner');
    if (banner) banner.hidden = false;
  }
  window.addEventListener('error', showFatalBanner);
  window.addEventListener('unhandledrejection', showFatalBanner);
  el('errorReload').onclick = () => location.replace(location.href);

  // State
  let langChoice = matchLanguage(new URLSearchParams(location.search).get('lang'));
  try { langChoice ||= matchLanguage(localStorage.getItem(LANG_KEY)); } catch {}
  let currentLang = 'en';

  const prefs = SnapDB.safeReadJSON(PREFS_KEY, { sound: false });
  const stats = SnapDB.safeReadJSON(STATS_KEY, { shredded: 0 });
  let cards = [];
  let activeFilter = 'all';
  let activeSample = 'electric';
  let cameraStream = null;
  let scanTimer = null;
  let lastScan = SnapBarcode39.parseTaiwanBill([]);
  let pendingEditor = null; // { imageCanvas, crop, urgency, barcode }
  let undoState = null;     // { card, timer }
  let toastTimer = null;
  let audioCtx = null;

  // Expose busy guard for site.js manual update reload safety.
  window.isAppBusy = () => Boolean(el('editorDialog')?.open || cameraStream);

  // Version badge (keep Beta tag strictly outside version.js RELEASE)
  el('version').textContent = RELEASE + ' · Beta';

  // Populate language dropdown
  const languageSelect = el('language');
  languageSelect.add(new Option('', 'auto'));
  for (const [code, text] of Object.entries(messages)) {
    languageSelect.add(new Option(text.name, code));
  }

  function t(key, vars) {
    const dict = messages[currentLang] || messages.en;
    let str = dict[key] ?? messages.en[key] ?? key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) str = str.replaceAll('{' + k + '}', String(v));
    }
    return str;
  }

  function renderRichParagraph(node, text) {
    node.replaceChildren();
    const parts = String(text || '').split(/(\*\*[^*]+\*\*)/g);
    for (const part of parts) {
      if (part.startsWith('**') && part.endsWith('**')) {
        const strong = document.createElement('strong');
        strong.textContent = part.slice(2, -2);
        node.append(strong);
      } else if (part) {
        node.append(document.createTextNode(part));
      }
    }
  }

  function applyTranslations() {
    currentLang = langChoice || detectLanguage(navigator.languages, navigator.language);
    document.documentElement.lang = currentLang;
    document.documentElement.dir = currentLang === 'ar' ? 'rtl' : 'ltr';
    document.title = t('appTitle');
    el('appTitle').textContent = t('appTitle');
    languageSelect.options[0].textContent = t('auto');
    languageSelect.value = langChoice || 'auto';
    el('language').setAttribute('aria-label', t('language'));
    el('help').setAttribute('aria-label', t('help'));
    el('close').setAttribute('aria-label', t('close'));
    el('editorClose').setAttribute('aria-label', t('close'));
    el('btnResetScan')?.setAttribute('aria-label', t('btnResetScan'));
    el('moreApps')?.setAttribute('aria-label', t('moreAppsAria'));
    el('manualBarcodeInput').placeholder = t('manualBarcodePlaceholder');
    for (const node of document.querySelectorAll('[data-text]')) {
      node.textContent = t(node.dataset.text);
    }
    for (const node of document.querySelectorAll('[data-rich]')) {
      renderRichParagraph(node, t(node.dataset.rich));
    }
    el('modeBadge').textContent = cameraStream ? t('modeLive') : (stageMode === 'photo' ? t('btnUpload') : t('modeDemo'));
    el('btnCamera').textContent = cameraStream ? t('btnStopCamera') : t('btnCamera');
    el('btnCamera').classList.toggle('primary-chip', Boolean(cameraStream));
    el('prefSound').checked = Boolean(prefs.sound);
    if (pendingEditor?.isEdit) el('editorHeading').textContent = t('editorEditTitle');
    if (!cameraStream && !pendingEditor && stageMode === 'demo') {
      drawDemoAndScan();
    }
    updateScanOverlay();
    renderTray();
  }

  languageSelect.onchange = () => {
    langChoice = matchLanguage(languageSelect.value);
    try {
      if (langChoice) localStorage.setItem(LANG_KEY, langChoice);
      else localStorage.removeItem(LANG_KEY);
    } catch {}
    if (location.protocol !== 'file:') {
      const url = new URL(location.href);
      url.searchParams.delete('lang');
      history.replaceState(null, '', url);
    }
    applyTranslations();
  };
  window.addEventListener('languagechange', () => { if (!langChoice) applyTranslations(); });

  // Toast helper (Top Layer popover-aware so it stays visible above <dialog>)
  function hideToast() {
    const toast = el('toast');
    if (typeof toast.hidePopover === 'function') {
      try { toast.hidePopover(); } catch {}
    }
    toast.hidden = true;
    el('toastUndo').hidden = true;
  }

  function showToast(message, opts) {
    clearTimeout(toastTimer);
    const toast = el('toast');
    const undoBtn = el('toastUndo');
    el('toastMsg').textContent = message;
    if (opts?.undo) {
      undoBtn.hidden = false;
      undoBtn.textContent = t('btnUndo');
    } else {
      undoBtn.hidden = true;
    }
    toast.hidden = false;
    if (typeof toast.showPopover === 'function') {
      try { toast.showPopover(); } catch {}
    }
    toastTimer = setTimeout(() => {
      hideToast();
      if (undoState && !opts?.keepUndo) {
        undoState = null;
      }
    }, opts?.duration || 2600);
  }

  el('toastUndo').onclick = async () => {
    if (!undoState) return;
    const restoredList = undoState.cards || (undoState.card ? [undoState.card] : []);
    undoState = null;
    clearTimeout(toastTimer);
    hideToast();
    for (const restored of restoredList) {
      await SnapDB.putCard(restored);
    }
    cards = await SnapDB.listCards();
    if (stats.shredded >= restoredList.length) {
      stats.shredded -= restoredList.length;
      SnapDB.safeWriteJSON(STATS_KEY, stats);
    }
    renderTray();
    showToast(t('toastRestored'), { duration: 1800 });
  };

  // Optional subtle Web Audio paper-shred burst (triggered ONLY on user shred click/swipe).
  function playShredSound() {
    if (!prefs.sound) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      const dur = 0.22;
      const sampleRate = audioCtx.sampleRate;
      const buffer = audioCtx.createBuffer(1, Math.floor(sampleRate * dur), sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        const env = Math.sin((i / data.length) * Math.PI);
        data[i] = (Math.random() * 2 - 1) * env * 0.14;
      }
      const noiseNode = audioCtx.createBufferSource();
      noiseNode.buffer = buffer;
      const filter = audioCtx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1800;
      filter.Q.value = 0.9;
      noiseNode.connect(filter).connect(audioCtx.destination);
      noiseNode.start();
    } catch {}
  }

  // Stage rendering (demo / camera / uploaded photo)
  let stageMode = 'demo'; // 'demo' | 'camera' | 'photo'
  const stageCanvas = el('stageCanvas');
  const stageCtx = stageCanvas.getContext('2d', { willReadFrequently: true });
  const video = el('cameraVideo');

  function formatDateISO(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + d;
  }

  function datePlusDays(days) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return formatDateISO(d);
  }

  function syncSampleBar() {
    el('sampleBar').hidden = stageMode !== 'demo';
  }

  function drawDemoAndScan() {
    stageMode = 'demo';
    el('stageHint').textContent = t('scanHint');
    syncSampleBar();
    SnapDemoBills.renderSample(stageCanvas, activeSample, currentLang);
    scanCanvasPixels(stageCanvas, true);
  }

  function scanCanvasPixels(canvas, quiet) {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const hits = SnapBarcode39.scanImageData(imgData, { rows: 64, y0: 0.05, y1: 0.95 });
    const parsed = SnapBarcode39.parseTaiwanBill(hits);
    if (stageMode === 'camera') {
      // Accumulate progressive 3-segment reads across frames during live camera scanning.
      const merged = [
        lastScan.seg1, lastScan.seg2, lastScan.seg3,
        ...hits.map(h => h.value)
      ].filter(Boolean);
      lastScan = SnapBarcode39.parseTaiwanBill(merged);
    } else {
      lastScan = parsed;
    }
    updateScanOverlay();
    if (!quiet) {
      if (parsed.seg1 || parsed.seg2 || parsed.seg3) {
        showToast(t('barcodeFound'), { duration: 1800 });
      } else {
        showToast(t('barcodeNone'), { duration: 2400 });
      }
    }
    return lastScan;
  }

  function updateScanOverlay() {
    const overlay = el('scanOverlay');
    const hasAny = Boolean(lastScan.seg1 || lastScan.seg2 || lastScan.seg3);
    overlay.hidden = !hasAny;
    el('segPill1').classList.toggle('ok', Boolean(lastScan.seg1));
    el('segPill2').classList.toggle('ok', Boolean(lastScan.seg2));
    el('segPill3').classList.toggle('ok', Boolean(lastScan.seg3));

    const parts = [];
    if (lastScan.dueDate) parts.push(lastScan.dueDate);
    if (lastScan.amount > 0) parts.push('NT$ ' + lastScan.amount.toLocaleString('en-US'));
    el('scanSummary').textContent = parts.join(' · ') || t('barcodePartial');
    el('btnResetScan').hidden = !(stageMode === 'camera' && hasAny);

    // Highlight suggested urgency shutter button!
    const sug = SnapBarcode39.suggestUrgency(lastScan.dueDate);
    for (const btn of document.querySelectorAll('.shutter')) {
      btn.classList.toggle('suggested', Boolean(sug && btn.dataset.urgency === sug));
    }
  }

  // Demo sample chips
  for (const chip of document.querySelectorAll('.sample-chip')) {
    chip.onclick = () => {
      stopCamera();
      activeSample = chip.dataset.sample;
      for (const c of document.querySelectorAll('.sample-chip')) {
        c.classList.toggle('active', c === chip);
      }
      drawDemoAndScan();
    };
  }

  // Live Camera control
  function pauseScanLoop() {
    if (scanTimer) { clearInterval(scanTimer); scanTimer = null; }
  }

  function startScanLoop() {
    if (!cameraStream || scanTimer) return;
    scanTimer = setInterval(() => {
      if (!cameraStream || video.readyState < 2) return;
      stageCanvas.width = video.videoWidth || 800;
      stageCanvas.height = video.videoHeight || 500;
      stageCtx.drawImage(video, 0, 0, stageCanvas.width, stageCanvas.height);
      scanCanvasPixels(stageCanvas, true);
    }, 600);
  }

  function stopCamera() {
    pauseScanLoop();
    if (cameraStream) {
      for (const track of cameraStream.getTracks()) track.stop();
      cameraStream = null;
    }
    video.hidden = true;
    video.srcObject = null;
    stageCanvas.hidden = false;
    el('modeBadge').textContent = t('modeDemo');
    el('btnCamera').textContent = t('btnCamera');
    el('btnCamera').classList.remove('primary-chip');
  }

  async function startCamera() {
    const isSecure = window.isSecureContext || ['localhost', '127.0.0.1'].includes(location.hostname);
    if (!isSecure || !navigator.mediaDevices?.getUserMedia) {
      el('stageHint').textContent = t('cameraHttpNote');
      showToast(t('cameraHttpNote'), { duration: 3000 });
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      });
      cameraStream = stream;
      stageMode = 'camera';
      syncSampleBar();
      el('stageHint').textContent = t('scanHint');
      lastScan = SnapBarcode39.parseTaiwanBill([]);
      updateScanOverlay();
      video.srcObject = stream;
      video.hidden = false;
      stageCanvas.hidden = true;
      el('modeBadge').textContent = t('modeLive');
      el('btnCamera').textContent = t('btnStopCamera');
      el('btnCamera').classList.add('primary-chip');
      startScanLoop();
    } catch {
      stopCamera();
      drawDemoAndScan();
      el('stageHint').textContent = t('cameraDenied');
      showToast(t('cameraDenied'), { duration: 2800 });
    }
  }

  el('btnCamera').onclick = () => {
    if (cameraStream) {
      stopCamera();
      drawDemoAndScan();
    } else {
      startCamera();
    }
  };

  el('btnResetScan').onclick = () => {
    lastScan = SnapBarcode39.parseTaiwanBill([]);
    updateScanOverlay();
    showToast(t('toastScanReset'), { duration: 1800 });
  };

  // Photo import fallback (re-drawn onto canvas to strip camera EXIF/GPS metadata automatically)
  el('photoInput').onchange = event => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    stopCamera();
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const maxW = 960;
      const scale = Math.min(1, maxW / (img.naturalWidth || 800));
      const w = Math.max(320, Math.round((img.naturalWidth || 800) * scale));
      const h = Math.max(200, Math.round((img.naturalHeight || 500) * scale));
      stageCanvas.width = w;
      stageCanvas.height = h;
      stageCtx.fillStyle = '#232b26';
      stageCtx.fillRect(0, 0, w, h);
      stageCtx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      stageMode = 'photo';
      syncSampleBar();
      el('stageHint').textContent = t('scanHint');
      el('modeBadge').textContent = t('btnUpload');
      scanCanvasPixels(stageCanvas, false);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      showToast(t('barcodeNone'), { duration: 2200 });
    };
    img.setAttribute('src', url);
  };

  // Capture frame and open 1-finger focus-strip crop editor
  function openEditorForUrgency(urgency) {
    pauseScanLoop();
    const snap = document.createElement('canvas');
    if (cameraStream && video.readyState >= 2) {
      snap.width = video.videoWidth || 800;
      snap.height = video.videoHeight || 500;
      snap.getContext('2d').drawImage(video, 0, 0, snap.width, snap.height);
      scanCanvasPixels(snap, true);
    } else {
      snap.width = stageCanvas.width || 800;
      snap.height = stageCanvas.height || 500;
      snap.getContext('2d').drawImage(stageCanvas, 0, 0);
    }

    const bc = lastScan;
    const defaultCrop = (stageMode === 'demo' && activeSample === 'slip')
      ? { x: 0.09, y: 0.32, w: 0.82, h: 0.28 }
      : { x: 0.08, y: 0.30, w: 0.84, h: 0.26 };

    pendingEditor = {
      isEdit: false,
      canvas: snap,
      crop: defaultCrop,
      urgency,
      barcode: { ...bc }
    };

    el('editorHeading').textContent = t('editorTitle');
    el('cropStageWrap').hidden = false;
    el('cropHintText').hidden = false;
    stripPreview.classList.remove('is-zoomed');

    // Smart defaults
    const titleFallback = urgency === 'today' ? t('defaultTitleToday')
      : urgency === 'soon' ? t('defaultTitleSoon') : t('defaultTitleWeek');
    let title = titleFallback;
    if (bc.billerCode) title = SnapBarcode39.guessBillerLabel(bc.billerCode, currentLang);
    else if (stageMode === 'demo') {
      const sampleObj = SnapDemoBills.getSamples().find(s => s.id === activeSample);
      if (sampleObj) title = currentLang.startsWith('zh') ? sampleObj.shortZh : sampleObj.shortEn;
    }

    const defaultDue = bc.dueDate || (urgency === 'today' ? datePlusDays(0) : urgency === 'soon' ? datePlusDays(3) : datePlusDays(7));
    el('editTitle').value = title;
    el('editAmount').value = bc.amount > 0 ? String(bc.amount) : '';
    el('editDate').value = defaultDue;
    el('editTime').value = urgency === 'today' ? '18:00' : '12:00';
    el('editAlarm').value = urgency === 'today' ? '30' : '60';
    el('manualBarcodeInput').value = [bc.seg1, bc.seg2, bc.seg3].filter(Boolean).join('\n');
    syncEditorUrgencyButtons(urgency);
    renderCropEditor();
    el('editorDialog').showModal();
  }

  // Edit an existing tray card & zoom-inspect its saved focus strip
  function openEditorForCard(card) {
    pauseScanLoop();
    const bc = card.barcode ? { ...card.barcode } : SnapBarcode39.parseTaiwanBill([]);
    pendingEditor = {
      isEdit: true,
      existingCard: card,
      urgency: card.urgency || 'today',
      barcode: bc
    };

    el('editorHeading').textContent = t('editorEditTitle');
    el('cropStageWrap').hidden = true;
    el('cropHintText').hidden = true;
    stripPreview.classList.add('is-zoomed');

    if (card.stripData) {
      paintStripCanvas(stripPreview, card.stripData);
    } else {
      stripPreview.width = 480;
      stripPreview.height = 80;
      stripCtx.clearRect(0, 0, stripPreview.width, stripPreview.height);
    }

    el('editTitle').value = card.title || '';
    el('editAmount').value = card.amount > 0 ? String(card.amount) : '';
    el('editDate').value = card.dueDate || datePlusDays(0);
    el('editTime').value = card.dueTime || '18:00';
    el('editAlarm').value = String(Number.isFinite(Number(card.alarmMinutes)) ? Number(card.alarmMinutes) : 60);
    el('manualBarcodeInput').value = [bc.seg1, bc.seg2, bc.seg3].filter(Boolean).join('\n');
    syncEditorUrgencyButtons(pendingEditor.urgency);
    el('editorDialog').showModal();
  }

  for (const btn of document.querySelectorAll('.shutter')) {
    btn.onclick = () => openEditorForUrgency(btn.dataset.urgency);
  }

  function syncEditorUrgencyButtons(urgency) {
    if (pendingEditor) pendingEditor.urgency = urgency;
    for (const b of document.querySelectorAll('.urg-opt')) {
      b.classList.toggle('active', b.dataset.editUrgency === urgency);
    }
  }
  for (const b of document.querySelectorAll('.urg-opt')) {
    b.onclick = () => syncEditorUrgencyButtons(b.dataset.editUrgency);
  }

  // Interactive crop box (single-finger drag & bottom-right handle resize)
  const cropCanvas = el('cropCanvas');
  const cropCtx = cropCanvas.getContext('2d');
  const stripPreview = el('stripPreview');
  const stripCtx = stripPreview.getContext('2d');
  let cropDrag = null;

  function renderCropEditor() {
    if (!pendingEditor) return;
    const { canvas: src, crop } = pendingEditor;
    cropCanvas.width = src.width;
    cropCanvas.height = src.height;
    cropCtx.drawImage(src, 0, 0);

    // Dim outside area
    const rx = crop.x * src.width;
    const ry = crop.y * src.height;
    const rw = crop.w * src.width;
    const rh = crop.h * src.height;

    cropCtx.save();
    cropCtx.fillStyle = 'rgba(20, 26, 22, 0.56)';
    cropCtx.fillRect(0, 0, src.width, ry);
    cropCtx.fillRect(0, ry + rh, src.width, src.height - ry - rh);
    cropCtx.fillRect(0, ry, rx, rh);
    cropCtx.fillRect(rx + rw, ry, src.width - rx - rw, rh);

    cropCtx.strokeStyle = '#f2c249';
    cropCtx.lineWidth = Math.max(3, src.width * 0.005);
    cropCtx.strokeRect(rx, ry, rw, rh);

    // Resize handle bottom-right
    const hs = Math.max(22, src.width * 0.036);
    cropCtx.fillStyle = '#f2c249';
    cropCtx.fillRect(rx + rw - hs, ry + rh - hs, hs, hs);
    cropCtx.restore();

    // Live cropped focus strip preview
    const outW = 480;
    const outH = Math.max(70, Math.min(180, Math.round(outW * (rh / Math.max(1, rw)))));
    stripPreview.width = outW;
    stripPreview.height = outH;
    stripCtx.drawImage(src, rx, ry, rw, rh, 0, 0, outW, outH);
  }

  function normPoint(event) {
    const rect = cropCanvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) / Math.max(1, rect.width),
      y: (event.clientY - rect.top) / Math.max(1, rect.height)
    };
  }

  cropCanvas.addEventListener('pointerdown', event => {
    if (!pendingEditor) return;
    const p = normPoint(event);
    const c = pendingEditor.crop;
    const nearCorner = Math.abs(p.x - (c.x + c.w)) < 0.09 && Math.abs(p.y - (c.y + c.h)) < 0.12;
    cropDrag = {
      mode: nearCorner ? 'resize' : 'move',
      startX: p.x,
      startY: p.y,
      orig: { ...c }
    };
    cropCanvas.setPointerCapture?.(event.pointerId);
  });

  cropCanvas.addEventListener('pointermove', event => {
    if (!cropDrag || !pendingEditor) return;
    const p = normPoint(event);
    const dx = p.x - cropDrag.startX;
    const dy = p.y - cropDrag.startY;
    const c = pendingEditor.crop;
    if (cropDrag.mode === 'resize') {
      c.w = Math.max(0.22, Math.min(1 - c.x, cropDrag.orig.w + dx));
      c.h = Math.max(0.10, Math.min(1 - c.y, cropDrag.orig.h + dy));
    } else {
      c.x = Math.max(0, Math.min(1 - c.w, cropDrag.orig.x + dx));
      c.y = Math.max(0, Math.min(1 - c.h, cropDrag.orig.y + dy));
    }
    renderCropEditor();
  });

  cropCanvas.addEventListener('pointerup', () => { cropDrag = null; });
  cropCanvas.addEventListener('pointercancel', () => { cropDrag = null; });

  // Manual barcode parser escape hatch
  el('btnParseBarcode').onclick = () => {
    if (!pendingEditor) return;
    const lines = el('manualBarcodeInput').value.split(/[\s,]+/).filter(Boolean);
    const parsed = SnapBarcode39.parseTaiwanBill(lines);
    pendingEditor.barcode = parsed;
    if (parsed.dueDate) el('editDate').value = parsed.dueDate;
    if (parsed.amount > 0) el('editAmount').value = String(parsed.amount);
    if (parsed.billerCode) el('editTitle').value = SnapBarcode39.guessBillerLabel(parsed.billerCode, currentLang);
    const sug = SnapBarcode39.suggestUrgency(parsed.dueDate);
    if (sug) syncEditorUrgencyButtons(sug);
    if (parsed.seg1 || parsed.seg2 || parsed.seg3) showToast(t('barcodeFound'), { duration: 1800 });
    else showToast(t('barcodeNone'), { duration: 2200 });
  };

  function closeEditor() {
    if (el('editorDialog').open) el('editorDialog').close();
    pendingEditor = null;
    if (cameraStream) startScanLoop();
  }
  el('editorDialog').addEventListener('close', () => {
    pendingEditor = null;
    if (cameraStream) startScanLoop();
  });
  el('editorClose').onclick = closeEditor;
  el('btnCancelEdit').onclick = closeEditor;

  // Export helper using attribute assignment for strict offline portability checks
  function triggerDownloadBlob(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.setAttribute('href', url);
    a.setAttribute('download', filename);
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  async function saveCardFromEditor(exportIcsAfter) {
    if (!pendingEditor) return;
    const prev = pendingEditor.isEdit ? pendingEditor.existingCard : null;
    const stripDataUrl = prev ? prev.stripData : stripPreview.toDataURL('image/jpeg', 0.78);
    const amountNum = Math.max(0, Math.round(Number(el('editAmount').value) || 0));
    const rawAlarm = Number(el('editAlarm').value);
    const alarmMinutes = Number.isFinite(rawAlarm) ? rawAlarm : 60;
    const card = {
      id: prev ? prev.id : ('c_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6)),
      urgency: pendingEditor.urgency,
      title: (el('editTitle').value || '').trim() || t('defaultBillTitle'),
      amount: amountNum,
      dueDate: el('editDate').value || datePlusDays(0),
      dueTime: el('editTime').value || '18:00',
      alarmMinutes,
      barcode: pendingEditor.barcode || null,
      stripData: stripDataUrl,
      icsExported: Boolean(exportIcsAfter || prev?.icsExported),
      createdAt: prev ? prev.createdAt : Date.now()
    };

    await SnapDB.putCard(card);
    cards = await SnapDB.listCards();
    closeEditor();
    renderTray();

    if (exportIcsAfter) {
      const icsText = SnapICS.generateICS(card, { calendarName: t('appTitle') });
      triggerDownloadBlob(icsText, SnapICS.safeFilename(card.title), 'text/calendar;charset=utf-8');
      showToast(t('toastICS'), { duration: 2400 });
    } else {
      showToast(t('toastSaved'), { duration: 2000 });
    }
  }

  el('btnSaveOnly').onclick = () => saveCardFromEditor(false);
  el('btnSaveICS').onclick = () => saveCardFromEditor(true);

  // Tray filters & rendering
  for (const tab of document.querySelectorAll('.filter-tab')) {
    tab.onclick = () => {
      activeFilter = tab.dataset.filter;
      for (const x of document.querySelectorAll('.filter-tab')) {
        const on = x === tab;
        x.classList.toggle('active', on);
        x.setAttribute('aria-selected', on ? 'true' : 'false');
      }
      renderTray();
    };
  }

  function dueLabelFor(dueDateISO) {
    if (!dueDateISO) return '';
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const [y, m, d] = dueDateISO.split('-').map(Number);
    const diff = Math.round((new Date(y, m - 1, d).getTime() - todayStart) / 86400000);
    if (diff < 0) return t('overdue');
    if (diff === 0) return t('dueToday');
    if (diff === 1) return t('dueTomorrow');
    return t('dueInDays', { d: diff });
  }

  function paintStripCanvas(canvas, dataUrl) {
    if (!dataUrl) return;
    const img = new Image();
    img.onload = () => {
      const ctx = canvas.getContext('2d');
      canvas.width = img.naturalWidth || 480;
      canvas.height = img.naturalHeight || 96;
      ctx.drawImage(img, 0, 0);
    };
    img.setAttribute('src', dataUrl);
  }

  async function shredCard(card, slotEl) {
    playShredSound();
    if (slotEl) slotEl.classList.add('shredding');
    await new Promise(resolve => setTimeout(resolve, 420));
    await SnapDB.deleteCard(card.id);
    cards = cards.filter(c => c.id !== card.id);
    stats.shredded = (stats.shredded || 0) + 1;
    SnapDB.safeWriteJSON(STATS_KEY, stats);
    undoState = { card };
    renderTray();
    showToast(t('toastShredded'), { undo: true, keepUndo: true, duration: 5000 });
  }

  function attachSwipeShred(cardEl, slotEl, card) {
    let startX = 0, startY = 0, dragging = false, dx = 0;
    cardEl.addEventListener('pointerdown', event => {
      if (event.target.closest('button, a, input, select')) return;
      startX = event.clientX;
      startY = event.clientY;
      dx = 0;
      dragging = false;
    });
    cardEl.addEventListener('pointermove', event => {
      if (!startX && !startY) return;
      const mx = event.clientX - startX;
      const my = event.clientY - startY;
      if (!dragging) {
        if (Math.abs(my) > 12 && Math.abs(my) > Math.abs(mx)) {
          startX = 0; startY = 0;
          return;
        }
        if (mx > 12 && mx > Math.abs(my)) {
          dragging = true;
          cardEl.classList.add('dragging');
          cardEl.setPointerCapture?.(event.pointerId);
        }
      }
      if (dragging) {
        dx = Math.max(0, mx);
        cardEl.style.transform = 'translateX(' + dx + 'px)';
        cardEl.style.opacity = String(Math.max(0.45, 1 - dx / 260));
      }
    });
    const finish = () => {
      if (!dragging) { startX = 0; startY = 0; return; }
      cardEl.classList.remove('dragging');
      const threshold = Math.min(130, Math.max(88, cardEl.offsetWidth * 0.32));
      if (dx >= threshold) {
        shredCard(card, slotEl);
      } else {
        cardEl.style.transform = '';
        cardEl.style.opacity = '';
      }
      dragging = false;
      startX = 0;
      startY = 0;
    };
    cardEl.addEventListener('pointerup', finish);
    cardEl.addEventListener('pointercancel', finish);
  }

  function renderTray() {
    const sorted = cards.slice().sort((a, b) => {
      const rank = { today: 0, soon: 1, week: 2 };
      const diff = (rank[a.urgency] ?? 9) - (rank[b.urgency] ?? 9);
      if (diff !== 0) return diff;
      return String(a.dueDate || '').localeCompare(String(b.dueDate || ''));
    });

    const cntToday = sorted.filter(c => c.urgency === 'today').length;
    const cntSoon = sorted.filter(c => c.urgency === 'soon').length;
    const cntWeek = sorted.filter(c => c.urgency === 'week').length;
    el('cntAll').textContent = String(sorted.length);
    el('cntToday').textContent = String(cntToday);
    el('cntSoon').textContent = String(cntSoon);
    el('cntWeek').textContent = String(cntWeek);
    el('shredCount').textContent = String(stats.shredded || 0);
    el('btnExportAll').hidden = sorted.length < 2;
    el('btnExportAll').disabled = sorted.length < 2;
    el('memoryBanner').hidden = !SnapDB.isMemoryFallback();

    const visible = activeFilter === 'all' ? sorted : sorted.filter(c => c.urgency === activeFilter);
    const list = el('cardList');
    list.replaceChildren();
    el('emptyState').hidden = visible.length > 0;

    for (const card of visible) {
      const slot = document.createElement('li');
      slot.className = 'card-slot';
      slot.dataset.cardId = card.id;

      const rail = document.createElement('div');
      rail.className = 'shred-rail';
      rail.textContent = t('swipeHint');

      const article = document.createElement('article');
      article.className = 'urgency-card ' + card.urgency;

      const top = document.createElement('div');
      top.className = 'card-top';
      const titleWrap = document.createElement('div');
      titleWrap.className = 'card-title-wrap';
      const h3 = document.createElement('h3');
      h3.className = 'card-title';
      h3.textContent = card.title;

      const meta = document.createElement('div');
      meta.className = 'card-meta';
      const badge = document.createElement('span');
      badge.className = 'due-badge ' + card.urgency;
      badge.textContent = dueLabelFor(card.dueDate) + (card.dueDate ? ' · ' + card.dueDate + (card.dueTime ? ' ' + card.dueTime : '') : '');
      meta.append(badge);
      if (card.amount > 0) {
        const amt = document.createElement('span');
        amt.className = 'amount-pill';
        amt.textContent = 'NT$ ' + Number(card.amount).toLocaleString('en-US');
        meta.append(amt);
      }
      if (card.icsExported) {
        const flag = document.createElement('span');
        flag.className = 'ics-flag';
        flag.textContent = '✓ ' + t('icsDone');
        meta.append(flag);
      }
      titleWrap.append(h3, meta);
      top.append(titleWrap);
      article.append(top);

      if (card.stripData) {
        const c = document.createElement('canvas');
        c.className = 'strip-canvas';
        c.title = t('editorEditTitle');
        c.onclick = () => openEditorForCard(card);
        paintStripCanvas(c, card.stripData);
        article.append(c);
      }

      const foot = document.createElement('div');
      foot.className = 'card-foot';
      const ret = document.createElement('span');
      ret.className = 'retention-note';
      ret.textContent = t('retentionLeft', { d: SnapDB.daysRemaining(card) });

      const actions = document.createElement('div');
      actions.className = 'card-actions';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'card-btn edit-btn';
      editBtn.textContent = t('btnEdit');
      editBtn.onclick = () => openEditorForCard(card);

      const icsBtn = document.createElement('button');
      icsBtn.type = 'button';
      icsBtn.className = 'card-btn ics-btn';
      icsBtn.textContent = t('btnExportICS');
      icsBtn.onclick = async () => {
        const icsText = SnapICS.generateICS(card, { calendarName: t('appTitle') });
        triggerDownloadBlob(icsText, SnapICS.safeFilename(card.title), 'text/calendar;charset=utf-8');
        card.icsExported = true;
        await SnapDB.putCard(card);
        renderTray();
        showToast(t('toastICS'), { duration: 2000 });
      };

      const shredBtn = document.createElement('button');
      shredBtn.type = 'button';
      shredBtn.className = 'card-btn shred-btn';
      shredBtn.textContent = t('btnShred');
      shredBtn.onclick = () => shredCard(card, slot);

      actions.append(editBtn, icsBtn, shredBtn);
      foot.append(ret, actions);
      article.append(foot);

      attachSwipeShred(article, slot, card);
      slot.append(rail, article);
      list.append(slot);
    }
  }

  el('btnExportAll').onclick = async () => {
    if (!cards.length) return;
    const icsText = SnapICS.generateICS(cards, { calendarName: t('appTitle') });
    triggerDownloadBlob(icsText, 'snap-urgency-all.ics', 'text/calendar;charset=utf-8');
    for (const c of cards) {
      c.icsExported = true;
      await SnapDB.putCard(c);
    }
    renderTray();
    showToast(t('toastICS'), { duration: 2200 });
  };

  // Help dialog, preferences & R053 share button
  const helpDialog = el('helpDialog');
  el('help').onclick = () => helpDialog.showModal();
  el('prefSound').onchange = () => {
    prefs.sound = el('prefSound').checked;
    SnapDB.safeWriteJSON(PREFS_KEY, prefs);
  };
  el('btnClearAll').onclick = async () => {
    if (!confirm(t('confirmClearAll'))) return;
    const backup = cards.slice();
    const count = backup.length;
    await SnapDB.clearAllCards();
    cards = [];
    stats.shredded = (stats.shredded || 0) + count;
    SnapDB.safeWriteJSON(STATS_KEY, stats);
    undoState = count > 0 ? { cards: backup } : null;
    renderTray();
    helpDialog.close();
    showToast(t('toastCleared'), { undo: count > 0, keepUndo: count > 0, duration: 5000 });
  };

  el('shareTool').onclick = async () => {
    const shareUrl = location.origin.startsWith('https://peterkuo.github.io')
      ? PUBLIC_URL
      : (location.protocol.startsWith('http') ? location.origin + location.pathname : PUBLIC_URL);
    if (navigator.share) {
      try {
        await navigator.share({ title: t('appTitle'), url: shareUrl });
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast(t('shareCopied'), { duration: 2000 });
    } catch {
      prompt(t('shareFailed'), shareUrl);
    }
  };

  // Global keyboard shortcuts (do not steal typing inside inputs)
  document.addEventListener('keydown', event => {
    const tag = event.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (el('editorDialog').open || helpDialog.open) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === '1') openEditorForUrgency('today');
    else if (event.key === '2') openEditorForUrgency('soon');
    else if (event.key === '3') openEditorForUrgency('week');
    else if (event.key === '?') { event.preventDefault(); helpDialog.showModal(); }
  });

  // Boot: apply translations, draw real demo bill + optical Code 39 scan, purge >14d sandbox cards
  async function boot() {
    applyTranslations();
    const { active, purgedCount } = await SnapDB.purgeExpired(Date.now());
    cards = active;
    renderTray();
    if (purgedCount > 0) {
      showToast(t('toastPurged', { n: purgedCount }), { duration: 3600 });
    }
  }
  boot();
})();
