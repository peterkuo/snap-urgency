# SnapUrgency

Live app: **https://peterkuo.github.io/snap-urgency/** · Directory: **https://peterkuo.github.io/webApps/**

**SnapUrgency** (`v001 · Beta`) is a zero-upload, offline-first paper deadline shutter and shredder tray for phones, tablets, and desktops. Put **Urgent Today**, **Within 3 Days**, and **This Week** directly on the shutter buttons, scan Taiwan 3-segment convenience-store **Code 39** bill barcodes locally (or crop a focus strip manually with zero OCR), hand the alarm to your native OS calendar as a standard **RFC 5545 `.ics`** file with `VALARM`, and swipe right to shred finished cards.

## Key Features

- **Three urgency shutters right on open**: Capture straight into **Urgent Today** (red), **Within 3 Days** (amber), or **This Week** (blue) — nothing ever pollutes your Photos album.
- **100% local Code 39 bill scanner**: Decodes Taiwan convenience-store 3-segment bill barcodes directly on canvas pixels (ROC due date in Segment 1, account ref in Segment 2, NTD amount in Segment 3) with independent bar/space calibration for ink-spread resilience. Includes a manual barcode paste escape hatch and a **1-finger focus-strip crop** for non-barcode slips (zero OCR).
- **Interactive camera-free Demo Mode**: Test the entire pipeline on desktop without a webcam using 4 procedurally drawn samples (Electricity, Credit Card, Parking Fee with real scannable Code 39 barcodes, plus an Expiry Slip).
- **RFC 5545 `.ics` calendar alarms**: Export single or all cards as crisp `.ics` files with `VALARM`, CRLF line endings, UTC timestamps, and UTF-8 safe 75-octet line folding. Raw images are never embedded in `.ics`.
- **Sandboxed IndexedDB + 14-day auto-shred**: Images stay isolated inside this device's IndexedDB. Cards older than 14 days are automatically purged on launch. Swipe right or tap **Shred** to destroy completed cards (with a 5-second in-memory Undo).

## Privacy & Page Views

All barcode scanning, image cropping, `.ics` generation, and card storage happen **100% locally in your browser** with zero uploads and no external APIs. On the official GitHub Pages site only, [GoatCounter](https://www.goatcounter.com/help/privacy) counts anonymous online page views under the fixed path `/snap-urgency/` with no URL parameters, fragments, bill data, or offline tracking.

## Updates and Offline Use

- **Browser tabs & directory launches** check for updates when opened or reloaded.
- **Installed Home Screen apps** stay isolated on their installed copy. Use **? → Check for updates and install** inside the app to update manually (never reloads while editing or running the camera).
- **Offline HTML single file**: Press `Ctrl+S` / `⌘S` or open **? → Download offline HTML** to save a standalone portable file that works via `file://` without internet and never auto-updates.

### Add to Home Screen

- **iPhone / iPad (Safari)**: Tap **Share** → **Add to Home Screen** → **Add**.
- **Android (Chrome)**: Open the **⋮** menu → **Install** or **Add to Home screen**.

## Languages

Automatic detection uses the browser's primary language (`navigator.languages[0]`, falling back to English if unsupported) with a manual selector for 18 languages (full English, Traditional Chinese, and Simplified Chinese UI; Arabic RTL supported).

## Version History

Open **? → Version history** while online to open or download older archived releases in isolated storage.

## Development

Requires Node.js 22.15+ (or 24+) and Git.

```sh
node tools/icons.mjs          # regenerate icons (only when changing artwork)
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

When authorized to release on clean `main`: `node tools/publish.mjs` verifies `tools/directory-names.json`, archives the prior build if present, runs verification, pushes `main`, and syncs the public directory.

## Author and License

I write under the pen name **TaiOne**, which sounds like Taiwan. If these little tools make your day a bit easier, I hope they’ll bring Taiwan a little closer to your heart.

[MIT License](LICENSE) · [Handoff (繁中)](docs/HANDOFF.md) · [Knowledge Base (繁中)](docs/KNOWLEDGE.md)
