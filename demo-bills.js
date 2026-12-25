'use strict';

// Procedural sample bills for camera-free Demo Mode.
// Uses real SnapBarcode39.drawCode39() so the optical scanner genuinely decodes pixels!
(function (root) {
  function pad2(n) { return String(n).padStart(2, '0'); }

  function addDays(offset) {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return d;
  }

  function toROCYYMMDD(date) {
    const roc = date.getFullYear() - 1911;
    const yy = String(roc % 100).padStart(2, '0');
    return yy + pad2(date.getMonth() + 1) + pad2(date.getDate());
  }

  function toROCYYMM(date) {
    const roc = date.getFullYear() - 1911;
    return String(roc % 100).padStart(2, '0') + pad2(date.getMonth() + 1);
  }

  function buildSegments(offsetDays, billerCode, accountRef, amount) {
    const due = addDays(offsetDays);
    const seg1 = toROCYYMMDD(due) + billerCode;
    const seg2 = accountRef;
    const seg3 = toROCYYMM(due) + '9A' + String(amount).padStart(9, '0');
    return [seg1, seg2, seg3];
  }

  function getSamples() {
    return [
      {
        id: 'electric',
        kind: 'bill',
        billerZh: '台灣電力公司・電費繳費通知單',
        billerEn: 'Taipower Electricity Bill',
        shortZh: '台電電費',
        shortEn: 'Electricity',
        badgeColor: '#2c5e4f',
        amount: 1420,
        offsetDays: 2,
        noteZh: '115年12月 電表期別',
        noteEn: 'Dec billing cycle',
        segments: buildSegments(2, '6T1', '0912345678901234', 1420)
      },
      {
        id: 'card',
        kind: 'bill',
        billerZh: '銀行信用卡・本期帳單',
        billerEn: 'Credit Card Statement',
        shortZh: '信用卡帳單',
        shortEn: 'Credit Card',
        badgeColor: '#a33830',
        amount: 6850,
        offsetDays: 0,
        noteZh: '今天截止・避免循環利息',
        noteEn: 'Due today — avoid late fee',
        segments: buildSegments(0, '550', '4123880019283746', 6850)
      },
      {
        id: 'parking',
        kind: 'bill',
        billerZh: '路邊停車繳費通知單',
        billerEn: 'Parking Fee Notice',
        shortZh: '停車繳費',
        shortEn: 'Parking Fee',
        badgeColor: '#2b5e7a',
        amount: 360,
        offsetDays: 5,
        noteZh: '超商掃三碼即可繳納',
        noteEn: 'Payable at convenience store',
        segments: buildSegments(5, '308', '8800123400005678', 360)
      },
      {
        id: 'slip',
        kind: 'slip',
        billerZh: '處方藥袋／冷藏鮮乳效期條',
        billerEn: 'Prescription / Expiry Slip',
        shortZh: '效期紙條',
        shortEn: 'Expiry Slip',
        badgeColor: '#a97118',
        amount: 0,
        offsetDays: 1,
        noteZh: '無條碼紙本・示範單指框選重點條',
        noteEn: 'No barcode — demo 1-finger focus strip',
        segments: null
      }
    ];
  }

  function renderSample(canvas, sampleId, lang) {
    const samples = getSamples();
    const s = samples.find(x => x.id === sampleId) || samples[0];
    const isZh = String(lang || '').startsWith('zh');
    const w = 800, h = 500;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    // Warm desk mat backdrop
    ctx.fillStyle = '#ddd7c9';
    ctx.fillRect(0, 0, w, h);

    // Subtle paper drop shadow
    ctx.fillStyle = 'rgba(40, 44, 38, 0.14)';
    ctx.fillRect(58, 36, w - 104, h - 62);

    // Paper sheet
    ctx.fillStyle = '#fffef9';
    ctx.fillRect(48, 28, w - 96, h - 56);

    // Subtle top band
    ctx.fillStyle = s.badgeColor;
    ctx.fillRect(48, 28, w - 96, 16);

    // Title
    ctx.fillStyle = '#263129';
    ctx.font = '700 28px system-ui, -apple-system, sans-serif';
    ctx.fillText(isZh ? s.billerZh : s.billerEn, 78, 88);

    // Sub note
    ctx.fillStyle = '#5a6359';
    ctx.font = '500 18px system-ui, -apple-system, sans-serif';
    ctx.fillText(isZh ? s.noteZh : s.noteEn, 78, 120);

    const due = addDays(s.offsetDays);
    const dueText = due.getFullYear() + '-' + pad2(due.getMonth() + 1) + '-' + pad2(due.getDate());

    // Decorative dashed divider
    ctx.strokeStyle = '#d3cec0';
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(76, 140);
    ctx.lineTo(w - 76, 140);
    ctx.stroke();
    ctx.setLineDash([]);

    if (s.kind === 'bill' && s.segments) {
      // Info pills (due date + amount)
      ctx.fillStyle = '#f3efe3';
      ctx.fillRect(78, 156, 300, 62);
      ctx.fillRect(402, 156, 320, 62);

      ctx.fillStyle = '#6b7269';
      ctx.font = '600 14px system-ui, sans-serif';
      ctx.fillText(isZh ? '繳費期限 DUE DATE' : 'DUE DATE', 94, 178);
      ctx.fillText(isZh ? '應繳金額 AMOUNT' : 'AMOUNT DUE', 418, 178);

      ctx.fillStyle = s.offsetDays === 0 ? '#b83c34' : '#263129';
      ctx.font = '700 26px ui-monospace, monospace';
      ctx.fillText(dueText, 94, 207);
      ctx.fillStyle = '#263129';
      ctx.fillText('NT$ ' + s.amount.toLocaleString('en-US'), 418, 207);

      // Draw 3 real scannable Code 39 barcodes stacked cleanly
      const labels = ['SEG 1 (DATE+CODE)', 'SEG 2 (ACCOUNT REF)', 'SEG 3 (CYCLE+AMT)'];
      const ys = [242, 318, 394];
      const bcWidths = [560, 640, 620];
      for (let i = 0; i < 3; i++) {
        const bw = bcWidths[i];
        const bx = 78;
        ctx.fillStyle = '#737970';
        ctx.font = '600 11px ui-monospace, monospace';
        ctx.fillText(labels[i], bx, ys[i] - 4);
        root.SnapBarcode39.drawCode39(ctx, s.segments[i], bx, ys[i], bw, 46, {
          quiet: 10, wideRatio: 2.5, bg: '#ffffff', fg: '#101412'
        });
        ctx.fillStyle = '#2e3530';
        ctx.font = '600 12px ui-monospace, monospace';
        ctx.fillText('*' + s.segments[i] + '*', bx + 14, ys[i] + 60);
      }

      // Stamp badge
      ctx.save();
      ctx.translate(w - 135, 92);
      ctx.rotate(-0.12);
      ctx.strokeStyle = 'rgba(184,60,52,0.45)';
      ctx.lineWidth = 3;
      ctx.strokeRect(-42, -20, 84, 34);
      ctx.fillStyle = 'rgba(184,60,52,0.6)';
      ctx.font = '700 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('DEMO', 0, 2);
      ctx.restore();
    } else {
      // Non-barcode slip (focus-strip crop demo)
      ctx.fillStyle = '#f9f3e6';
      ctx.fillRect(78, 166, w - 156, 128);
      ctx.strokeStyle = '#a97118';
      ctx.lineWidth = 3;
      ctx.strokeRect(78, 166, w - 156, 128);

      ctx.fillStyle = '#7a5210';
      ctx.font = '700 22px system-ui, sans-serif';
      ctx.fillText(isZh ? '⚠️ 重要期限：開封後 3 日內食用／回診前領藥' : 'IMPORTANT: Finish within 3 days / Refill before visit', 102, 214);

      ctx.fillStyle = '#263129';
      ctx.font = '700 34px ui-monospace, monospace';
      ctx.fillText((isZh ? '效期 ' : 'EXP ') + dueText + '  18:00', 102, 266);

      ctx.fillStyle = '#5a6359';
      ctx.font = '500 18px system-ui, sans-serif';
      ctx.fillText(isZh ? '1. 飯後服用，避免與茶同時' : '1. Take after meals, avoid tea', 96, 346);
      ctx.fillText(isZh ? '2. 保存於陰涼乾燥處 25°C 以下' : '2. Store cool & dry under 25°C', 96, 382);
      ctx.fillText(isZh ? '3. 按快門後拖曳黃框裁下重點條即可' : '3. Snap & drag focus strip to crop key line', 96, 418);
    }

    return s;
  }

  const api = { getSamples, renderSample };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SnapDemoBills = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
