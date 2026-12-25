'use strict';

// Pure JS RFC 5545 standard .ics generator with VALARM alarms.
// Zero network requests, zero embedded images, UTF-8 safe 75-octet line folding.
(function (root) {
  function pad2(n) { return String(n).padStart(2, '0'); }

  function formatUTC(date) {
    const d = date instanceof Date ? date : new Date(date);
    return (
      d.getUTCFullYear() +
      pad2(d.getUTCMonth() + 1) +
      pad2(d.getUTCDate()) +
      'T' +
      pad2(d.getUTCHours()) +
      pad2(d.getUTCMinutes()) +
      pad2(d.getUTCSeconds()) +
      'Z'
    );
  }

  function escapeText(value) {
    return String(value || '')
      .replaceAll('\\', '\\\\')
      .replaceAll('\r\n', '\n')
      .replaceAll('\r', '\n')
      .replaceAll('\n', '\\n')
      .replaceAll(';', '\\;')
      .replaceAll(',', '\\,');
  }

  // RFC 5545 §3.1: fold lines to max 75 octets without splitting multi-byte UTF-8 sequences.
  function foldLine(line) {
    const encoder = new TextEncoder();
    if (encoder.encode(line).length <= 75) return line;
    const chunks = [];
    let current = '';
    let bytes = 0;
    const limit = () => (chunks.length === 0 ? 75 : 74);
    for (const ch of line) {
      const chBytes = encoder.encode(ch).length;
      if (bytes + chBytes > limit()) {
        chunks.push(current);
        current = ch;
        bytes = chBytes;
      } else {
        current += ch;
        bytes += chBytes;
      }
    }
    if (current) chunks.push(current);
    return chunks.join('\r\n ');
  }

  function triggerValue(minutes) {
    const m = Math.max(0, Math.round(Number(minutes) || 0));
    if (m === 0) return '-PT0M';
    if (m % 1440 === 0) return '-P' + (m / 1440) + 'D';
    if (m % 60 === 0) return '-PT' + (m / 60) + 'H';
    return '-PT' + m + 'M';
  }

  function parseDueDateTime(dueISO, dueTime) {
    if (dueISO && /^\d{4}-\d{2}-\d{2}$/.test(dueISO)) {
      const [y, m, d] = dueISO.split('-').map(Number);
      const [hh, mm] = (dueTime && /^\d{2}:\d{2}$/.test(dueTime) ? dueTime : '18:00').split(':').map(Number);
      return new Date(y, m - 1, d, hh, mm, 0);
    }
    return new Date(Date.now() + 2 * 3600000);
  }

  function urgencyPrefix(urgency) {
    if (urgency === 'today') return '[!] ';
    if (urgency === 'soon') return '[3D] ';
    return '[W] ';
  }

  function buildEventLines(card, nowDate) {
    const start = parseDueDateTime(card.dueDate, card.dueTime);
    const end = new Date(start.getTime() + 30 * 60000);
    const summaryBase = card.title || 'SnapUrgency Task';
    const amountSuffix = card.amount > 0 ? ' (NT$ ' + Number(card.amount).toLocaleString('en-US') + ')' : '';
    const summary = urgencyPrefix(card.urgency) + summaryBase + amountSuffix;
    const descParts = [];
    if (card.amount > 0) descParts.push('Amount: NT$ ' + Number(card.amount).toLocaleString('en-US'));
    if (card.barcode?.seg1) descParts.push('Seg1: ' + card.barcode.seg1);
    if (card.barcode?.seg2) descParts.push('Seg2: ' + card.barcode.seg2);
    if (card.barcode?.seg3) descParts.push('Seg3: ' + card.barcode.seg3);
    if (card.note) descParts.push(card.note);
    descParts.push('Created locally with SnapUrgency (zero upload).');
    const description = descParts.join('\n');
    const alarmMin = card.alarmMinutes ?? 60;
    const priority = card.urgency === 'today' ? 1 : card.urgency === 'soon' ? 3 : 5;
    const uid = 'snap-urgency-' + String(card.id || Date.now()).replace(/[^A-Za-z0-9_-]/g, '') + '@local.invalid';

    return [
      'BEGIN:VEVENT',
      'UID:' + uid,
      'DTSTAMP:' + formatUTC(nowDate || new Date()),
      'DTSTART:' + formatUTC(start),
      'DTEND:' + formatUTC(end),
      'SUMMARY:' + escapeText(summary),
      'DESCRIPTION:' + escapeText(description),
      'PRIORITY:' + priority,
      'STATUS:CONFIRMED',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'DESCRIPTION:' + escapeText(summary),
      'TRIGGER:' + triggerValue(alarmMin),
      'END:VALARM',
      'END:VEVENT'
    ];
  }

  function generateICS(cards, opts) {
    const list = Array.isArray(cards) ? cards : [cards];
    const now = opts?.now || new Date();
    const calName = opts?.calendarName || 'SnapUrgency';
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//TaiOne//SnapUrgency//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'X-WR-CALNAME:' + escapeText(calName)
    ];
    for (const card of list) {
      if (!card) continue;
      lines.push(...buildEventLines(card, now));
    }
    lines.push('END:VCALENDAR');
    return lines.map(foldLine).join('\r\n') + '\r\n';
  }

  function safeFilename(name) {
    const cleaned = String(name || 'snap-urgency')
      .replace(/[\\/:*?"<>|\x00-\x1f]+/g, '-')
      .trim()
      .slice(0, 48);
    return (cleaned || 'snap-urgency') + '.ics';
  }

  const api = {
    formatUTC,
    escapeText,
    foldLine,
    triggerValue,
    parseDueDateTime,
    generateICS,
    safeFilename
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SnapICS = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
