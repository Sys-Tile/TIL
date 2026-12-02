// PWA アイコン生成: node scripts/generate-icons.cjs
// public/favicon.svg を Chromium (Playwright) でラスタライズする
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const svg = fs.readFileSync(path.join(__dirname, '../public/favicon.svg'), 'utf8');
const out = path.join(__dirname, '../public');
const targets = [
  { file: 'pwa-192x192.png', size: 192, pad: 0 },
  { file: 'pwa-512x512.png', size: 512, pad: 0 },
  // maskable: セーフゾーン (中央 80%) に収まるよう余白を付ける
  { file: 'maskable-512x512.png', size: 512, pad: 0.12 },
  { file: 'apple-touch-icon.png', size: 180, pad: 0 },
];

(async () => {
  const browser = await chromium.launch();
  for (const t of targets) {
    const page = await browser.newPage({ viewport: { width: t.size, height: t.size } });
    const inner = Math.round(t.size * (1 - t.pad * 2));
    await page.setContent(
      `<html><body style="margin:0;background:#0078D4;display:grid;place-items:center;height:100vh">` +
        `<div style="width:${inner}px;height:${inner}px">${svg.replace('<svg ', '<svg width="100%" height="100%" ')}</div></body></html>`,
    );
    await page.screenshot({ path: path.join(out, t.file) });
    await page.close();
    console.log('wrote', t.file);
  }
  await browser.close();
})();
