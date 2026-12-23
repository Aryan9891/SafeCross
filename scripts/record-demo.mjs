// Continuous screen recording of the running SafeCross static build (out/)
// with a visible synthetic cursor overlay for demo assembly.
// Usage: node scripts/record-demo.mjs

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

const outDir = path.join(process.cwd(), 'out');
const videoDir = path.join(process.cwd(), 'deliverables', 'video-raw');
fs.mkdirSync(videoDir, { recursive: true });

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  let filePath = path.join(outDir, urlPath === '/' ? 'index.html' : urlPath);
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(outDir, 'index.html');
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}`;

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: true,
});

const context = await browser.newContext({
  viewport: { width: 1280, height: 720 },
  recordVideo: { dir: videoDir, size: { width: 1280, height: 720 } },
});

const page = await context.newPage();

// Inject visible cursor ring
await page.addInitScript(() => {
  window.addEventListener('DOMContentLoaded', () => {
    const cursor = document.createElement('div');
    cursor.id = 'demo-cursor';
    Object.assign(cursor.style, {
      position: 'fixed',
      width: '18px',
      height: '18px',
      borderRadius: '50%',
      border: '2.5px solid #c8371b',
      background: 'rgba(200, 55, 27, 0.25)',
      pointerEvents: 'none',
      zIndex: '999999',
      transform: 'translate(-50%, -50%)',
      left: '640px',
      top: '360px',
      transition: 'left 0.12s linear, top 0.12s linear',
    });
    document.body.appendChild(cursor);
    document.addEventListener('mousemove', (e) => {
      cursor.style.left = `${e.clientX}px`;
      cursor.style.top = `${e.clientY}px`;
    });
  });
});

async function moveAndClick(selector) {
  const loc = page.locator(selector).first();
  const box = await loc.boundingBox();
  if (box) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 18 });
    await page.waitForTimeout(300);
    await loc.click();
  }
}

try {
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.waitForTimeout(4000);

  // 1. Click top flagged site on Ghaziabad
  await moveAndClick('.site-name-btn');
  await page.waitForTimeout(6000);

  // 2. Switch across Rural NH-9, Rural NH-58, Bhubaneswar, back to Ghaziabad
  const tabs = page.locator('.area-tab');
  const count = await tabs.count();
  for (let i = 1; i < count; i++) {
    await tabs.nth(i).hover();
    await tabs.nth(i).click();
    await page.waitForTimeout(4000);
  }
  await tabs.nth(0).click();
  await page.waitForTimeout(3000);

  // 3. Open Assumptions panel
  await moveAndClick('.assumptions-panel button');
  await page.waitForTimeout(5000);

  // 4. Toggle "Checked on ground" checkbox on first item
  await moveAndClick('.site-card input[type="checkbox"]');
  await page.waitForTimeout(2500);

  // 5. Hover Export buttons
  await moveAndClick('button:has-text("Export CSV")');
  await page.waitForTimeout(3000);
} finally {
  await context.close();
  await browser.close();
  server.close();
}

console.log('Raw demo video recorded in', videoDir);
