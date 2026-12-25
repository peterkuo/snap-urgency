'use strict';

// Pure JS ISO/IEC 16388 Code 39 encoder/decoder + Taiwan 3-segment bill barcode parser.
// Runs 100% locally in browser and Node.js with zero dependencies.
(function (root) {
  // Pattern encoding: 9 elements (bar, space, bar, space, bar, space, bar, space, bar)
  // 'n' = narrow (1), 'w' = wide (2 or 3)
  const CODE39 = {
    '0': 'nnnwwnwnn', '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn',
    '4': 'nnnwwnnnw', '5': 'wnnwwnnnn', '6': 'nnwwwnnnn', '7': 'nnnwnnwnw',
    '8': 'wnnwnnwnn', '9': 'nnwwnnwnn', 'A': 'wnnnnwnnw', 'B': 'nnwnnwnnw',
    'C': 'wnwnnwnnn', 'D': 'nnnnwwnnw', 'E': 'wnnnwwnnn', 'F': 'nnwnwwnnn',
    'G': 'nnnnnwwnw', 'H': 'wnnnnwwnn', 'I': 'nnwnnwwnn', 'J': 'nnnnwwwnn',
    'K': 'wnnnnnnww', 'L': 'nnwnnnnww', 'M': 'wnwnnnnwn', 'N': 'nnnnwnnww',
    'O': 'wnnnwnnwn', 'P': 'nnwnwnnwn', 'Q': 'nnnnnnwww', 'R': 'wnnnnnwwn',
    'S': 'nnwnnnwwn', 'T': 'nnnnwnwwn', 'U': 'wwnnnnnnw', 'V': 'nwwnnnnnw',
    'W': 'wwwnnnnnn', 'X': 'nwnnwnnnw', 'Y': 'wwnnwnnnn', 'Z': 'nwwnwnnnn',
    '-': 'nwnnnnwnw', '.': 'wwnnnnwnn', ' ': 'nwwnnnwnn', '$': 'nwnwnwnnn',
    '/': 'nwnwnnnwn', '+': 'nwnnnwnwn', '%': 'nnnwnwnwn', '*': 'nwnnwnwnn'
  };

  const REVERSE = Object.create(null);
  for (const [ch, pat] of Object.entries(CODE39)) REVERSE[pat] = ch;

  function encodeBars(text, wideRatio) {
    const ratio = wideRatio || 2.5;
    const clean = String(text || '').toUpperCase().replace(/[^0-9A-Z\-. $/+%]/g, '');
    const full = '*' + clean + '*';
    const bars = []; // array of { isBar: boolean, units: number }
    for (let i = 0; i < full.length; i++) {
      const pat = CODE39[full[i]];
      for (let j = 0; j < 9; j++) {
        bars.push({ isBar: j % 2 === 0, units: pat[j] === 'w' ? ratio : 1 });
      }
      if (i < full.length - 1) bars.push({ isBar: false, units: 1 });
    }
    return bars;
  }

  function drawCode39(ctx, text, x, y, width, height, opts) {
    const quiet = opts?.quiet ?? 10;
    const bars = encodeBars(text, opts?.wideRatio || 2.6);
    const totalUnits = bars.reduce((s, b) => s + b.units, 0) + quiet * 2;
    const unitPx = width / totalUnits;
    ctx.save();
    ctx.fillStyle = opts?.bg || '#ffffff';
    ctx.fillRect(x, y, width, height);
    ctx.fillStyle = opts?.fg || '#111111';
    let cur = x + quiet * unitPx;
    for (const b of bars) {
      const next = cur + b.units * unitPx;
      if (b.isBar) {
        const x0 = Math.round(cur);
        const x1 = Math.max(x0 + 1, Math.round(next));
        ctx.fillRect(x0, y, x1 - x0, height);
      }
      cur = next;
    }
    ctx.restore();
    return unitPx;
  }

  function classifyNine(runs) {
    // Expect 9 positive lengths: 5 bars (even indices) & 4 spaces (odd indices).
    // Calibrate bars and spaces separately to resist camera ink spread & subpixel rounding.
    const bars = [runs[0], runs[2], runs[4], runs[6], runs[8]];
    const spaces = [runs[1], runs[3], runs[5], runs[7]];
    const bs = bars.slice().sort((a, b) => a - b);
    const ss = spaces.slice().sort((a, b) => a - b);
    if (bs[0] <= 0 || ss[0] <= 0) return null;

    // Standard case: 2 wide bars + 1 wide space (digits, letters, '-', '.', ' ', '*').
    const barNarrow = (bs[0] + bs[1] + bs[2]) / 3;
    const barWide = (bs[3] + bs[4]) / 2;
    const spNarrow = (ss[0] + ss[1] + ss[2]) / 3;
    const spWide = ss[3];
    if (barWide >= barNarrow * 1.45 && barWide <= barNarrow * 4.8 && bs[3] > bs[2] * 1.2 &&
        spWide >= spNarrow * 1.45 && spWide <= spNarrow * 4.8 && ss[3] > ss[2] * 1.2) {
      const bTh = (bs[2] + bs[3]) / 2;
      const sTh = (ss[2] + ss[3]) / 2;
      let pat = '';
      for (let i = 0; i < 9; i++) {
        pat += (i % 2 === 0 ? runs[i] >= bTh : runs[i] >= sTh) ? 'w' : 'n';
      }
      if (REVERSE[pat]) return REVERSE[pat];
    }

    // Special case: 0 wide bars + 3 wide spaces ('$', '/', '+', '%').
    const sp3Wide = (ss[1] + ss[2] + ss[3]) / 3;
    if (bs[4] <= bs[0] * 1.65 && sp3Wide >= ss[0] * 1.45 && sp3Wide <= ss[0] * 4.8 && ss[1] > ss[0] * 1.2) {
      const sTh = (ss[0] + ss[1]) / 2;
      let pat = '';
      for (let i = 0; i < 9; i++) {
        pat += (i % 2 === 1 && runs[i] >= sTh) ? 'w' : 'n';
      }
      if (REVERSE[pat]) return REVERSE[pat];
    }

    return null;
  }

  function decodeRuns(runs) {
    // Find every start/stop '*' pattern on bar positions (even indices where isBar is true).
    const results = [];
    for (let dir = 0; dir < 2; dir++) {
      const seq = dir === 0 ? runs : runs.slice().reverse();
      let startBar = seq.startIsBar ? 0 : 1;
      if (dir === 1) {
        const endIsBar = ((seq.length - 1) % 2 === 0) ? seq.startIsBar : !seq.startIsBar;
        startBar = endIsBar ? 0 : 1;
      }
      for (let i = startBar; i + 8 < seq.length; i += 2) {
        const ch = classifyNine(seq.slice(i, i + 9));
        if (ch !== '*') continue;
        // Attempt to read full Code 39 message starting here.
        let pos = i + 10; // skip inter-character narrow space
        let out = '';
        let ok = true;
        let maxNarrow = 0;
        let firstGap = seq[i + 9];
        const refSorted = seq.slice(i, i + 9).sort((a, b) => a - b);
        maxNarrow = refSorted[5];
        if (!firstGap || firstGap > maxNarrow * 4.5) continue;

        while (pos + 8 < seq.length) {
          const sym = classifyNine(seq.slice(pos, pos + 9));
          if (!sym) { ok = false; break; }
          if (sym === '*') {
            if (out.length >= 3) results.push(out);
            break;
          }
          out += sym;
          pos += 10;
        }
        if (ok && out.length >= 3) i = pos;
      }
    }
    return results;
  }

  function binarizeRow(gray, width, threshold) {
    const bits = new Uint8Array(width);
    for (let x = 0; x < width; x++) bits[x] = gray[x] < threshold ? 1 : 0;
    return bits;
  }

  function otsuThreshold(gray) {
    const hist = new Uint32Array(256);
    for (let i = 0; i < gray.length; i++) hist[gray[i]]++;
    const total = gray.length;
    let sum = 0;
    for (let t = 0; t < 256; t++) sum += t * hist[t];
    let sumB = 0, wB = 0, maxVar = -1, best = 128;
    for (let t = 0; t < 256; t++) {
      wB += hist[t];
      if (!wB) continue;
      const wF = total - wB;
      if (!wF) break;
      sumB += t * hist[t];
      const mB = sumB / wB;
      const mF = (sum - sumB) / wF;
      const diff = mB - mF;
      const between = wB * wF * diff * diff;
      if (between > maxVar) { maxVar = between; best = t; }
    }
    return best;
  }

  function runsFromBits(bits) {
    const runs = [];
    let cur = bits[0], len = 1;
    for (let i = 1; i < bits.length; i++) {
      if (bits[i] === cur) len++;
      else { runs.push(len); cur = bits[i]; len = 1; }
    }
    runs.push(len);
    runs.startIsBar = bits[0] === 1;
    return runs;
  }

  function decodeRow(rgba, width, y, stepX) {
    const stride = stepX || 1;
    const cols = Math.floor(width / stride);
    const gray = new Uint8Array(cols);
    let min = 255, max = 0;
    const rowBase = y * width * 4;
    for (let i = 0; i < cols; i++) {
      const idx = rowBase + i * stride * 4;
      const g = (rgba[idx] * 299 + rgba[idx + 1] * 587 + rgba[idx + 2] * 114) / 1000 | 0;
      gray[i] = g;
      if (g < min) min = g;
      if (g > max) max = g;
    }
    if (max - min < 32) return [];
    const found = new Set();
    const otsu = otsuThreshold(gray);
    const thresholds = [otsu, Math.round((min + max) / 2)];
    for (const th of thresholds) {
      const bits = binarizeRow(gray, cols, th);
      const runs = runsFromBits(bits);
      if (runs.length < 28) continue;
      for (const code of decodeRuns(runs)) found.add(code);
    }
    return [...found];
  }

  function scanImageData(imageData, opts) {
    const { data, width, height } = imageData;
    const maxRows = opts?.rows || 56;
    const yStart = Math.max(0, Math.floor((opts?.y0 ?? 0.04) * height));
    const yEnd = Math.min(height - 1, Math.floor((opts?.y1 ?? 0.96) * height));
    const step = Math.max(1, Math.floor((yEnd - yStart) / maxRows));
    const counts = new Map();
    for (let y = yStart; y <= yEnd; y += step) {
      const hits = decodeRow(data, width, y, 1);
      for (const code of hits) counts.set(code, (counts.get(code) || 0) + 1);
    }
    // Sort by scanline vote count descending; keep readings seen reliably (or unique hits if thin barcode).
    const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    return sorted.map(([value, votes]) => ({ value, votes }));
  }

  function pad2(n) { return String(n).padStart(2, '0'); }

  function isValidDate(y, m, d) {
    if (m < 1 || m > 12 || d < 1 || d > 31) return false;
    const dt = new Date(y, m - 1, d);
    return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
  }

  function parseROCYYMMDD(yyMMdd) {
    if (!/^\d{6}$/.test(yyMMdd)) return null;
    const yy = Number(yyMMdd.slice(0, 2));
    const mm = Number(yyMMdd.slice(2, 4));
    const dd = Number(yyMMdd.slice(4, 6));
    // Taiwan 3-segment bills encode ROC year as 2 digits (e.g., 15 -> ROC 115 -> CE 2026).
    const rocYear = yy <= 80 ? 100 + yy : yy;
    const ceYear = 1911 + rocYear;
    if (!isValidDate(ceYear, mm, dd)) return null;
    return ceYear + '-' + pad2(mm) + '-' + pad2(dd);
  }

  function parseROCYYMM(yyMM) {
    if (!/^\d{4}$/.test(yyMM)) return null;
    const yy = Number(yyMM.slice(0, 2));
    const mm = Number(yyMM.slice(2, 4));
    if (mm < 1 || mm > 12) return null;
    const rocYear = yy <= 80 ? 100 + yy : yy;
    return (1911 + rocYear) + '-' + pad2(mm);
  }

  // Classify a single scanned Code 39 value into Taiwan 3-segment bill segment 1, 2, or 3.
  function classifyTaiwanSegment(raw) {
    const value = String(raw || '').trim().toUpperCase().replace(/^\*+|\*+$/g, '');
    if (value.length === 9 && /^\d{6}[0-9A-Z]{3}$/.test(value)) {
      const dueDate = parseROCYYMMDD(value.slice(0, 6));
      if (dueDate) {
        return { segment: 1, raw: value, dueDate, billerCode: value.slice(6, 9) };
      }
    }
    if (value.length === 15 && /^\d{4}[0-9A-Z]{2}\d{9}$/.test(value)) {
      const billingMonth = parseROCYYMM(value.slice(0, 4));
      const amount = Number(value.slice(6, 15));
      if (billingMonth && Number.isFinite(amount)) {
        return { segment: 3, raw: value, billingMonth, checkCode: value.slice(4, 6), amount };
      }
    }
    if (value.length === 16 && /^[0-9A-Z]{16}$/.test(value)) {
      return { segment: 2, raw: value, accountRef: value };
    }
    return null;
  }

  function parseTaiwanBill(rawCodes) {
    const result = {
      seg1: null, seg2: null, seg3: null,
      dueDate: null, amount: null, billerCode: null,
      accountRef: null, billingMonth: null, complete: false,
      rawList: []
    };
    const seen = new Set();
    for (const entry of rawCodes || []) {
      const str = typeof entry === 'string' ? entry : entry?.value;
      if (!str || seen.has(str)) continue;
      seen.add(str);
      result.rawList.push(str);
      const parsed = classifyTaiwanSegment(str);
      if (!parsed) continue;
      if (parsed.segment === 1 && !result.seg1) {
        result.seg1 = parsed.raw;
        result.dueDate = parsed.dueDate;
        result.billerCode = parsed.billerCode;
      } else if (parsed.segment === 2 && !result.seg2) {
        result.seg2 = parsed.raw;
        result.accountRef = parsed.accountRef;
      } else if (parsed.segment === 3 && !result.seg3) {
        result.seg3 = parsed.raw;
        result.amount = parsed.amount;
        result.billingMonth = parsed.billingMonth;
      }
    }
    result.complete = Boolean(result.seg1 && result.seg2 && result.seg3);
    return result;
  }

  function suggestUrgency(dueDateISO, nowDate) {
    if (!dueDateISO) return null;
    const now = nowDate ? new Date(nowDate) : new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const [y, m, d] = dueDateISO.split('-').map(Number);
    const dueStart = new Date(y, m - 1, d).getTime();
    const days = Math.round((dueStart - todayStart) / 86400000);
    if (days <= 1) return 'today';
    if (days <= 3) return 'soon';
    return 'week';
  }

  // Known generic Taiwan biller hints (non-exhaustive, purely helpful labels)
  function guessBillerLabel(code, lang) {
    const map = {
      '6T1': { zh: '台電電費帳單', en: 'Electricity Bill' },
      '6T2': { zh: '自來水費帳單', en: 'Water Bill' },
      '550': { zh: '信用卡繳費單', en: 'Credit Card Bill' },
      '401': { zh: '健保／稅費單', en: 'Health / Tax Notice' },
      '712': { zh: '電信帳單', en: 'Telecom Bill' },
      '308': { zh: '停車費通知', en: 'Parking Fee Notice' }
    };
    const hit = map[String(code || '').toUpperCase()];
    if (!hit) return lang && lang.startsWith('zh') ? '超商帳單' : 'Bill Payment';
    return lang && lang.startsWith('zh') ? hit.zh : hit.en;
  }

  const api = {
    CODE39,
    encodeBars,
    drawCode39,
    decodeRow,
    scanImageData,
    classifyTaiwanSegment,
    parseTaiwanBill,
    parseROCYYMMDD,
    suggestUrgency,
    guessBillerLabel
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SnapBarcode39 = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
