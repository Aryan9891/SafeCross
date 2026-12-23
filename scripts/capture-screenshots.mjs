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
const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  let filePath = path.join(outDir, urlPath === '/' ? 'index.html' : urlPath);
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(outDir, 'index.html');
  }
  const ext = path.extname(filePath);
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}`;

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: true,
});

const shotDir = path.join(process.cwd(), 'deliverables', 'screenshots');
fs.mkdirSync(shotDir, { recursive: true });

try {
  // 1. Desktop 1920x1080
  const ctx1 = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page1 = await ctx1.newPage();
  const errors1 = [];
  page1.on('pageerror', (e) => errors1.push(e.message));
  await page1.goto(baseUrl, { waitUntil: 'networkidle' });
  await page1.waitForTimeout(2000);
  const hasOsmAttr = await page1.locator('.leaflet-control-attribution').innerText();
  await page1.screenshot({ path: path.join(shotDir, 'desktop-1920x1080.png'), fullPage: false });
  await ctx1.close();

  // 2. Mobile 360x800
  const ctx2 = await browser.newContext({ viewport: { width: 360, height: 800 } });
  const page2 = await ctx2.newPage();
  const errors2 = [];
  page2.on('pageerror', (e) => errors2.push(e.message));
  await page2.goto(baseUrl, { waitUntil: 'networkidle' });
  await page2.waitForTimeout(2000);
  const overflow = await page2.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth
  );
  await page2.screenshot({ path: path.join(shotDir, 'mobile-360x800.png'), fullPage: false });
  await ctx2.close();

  console.log('Desktop attribution:', hasOsmAttr.replace(/\s+/g, ' '));
  console.log('Desktop page errors:', errors1.length);
  console.log('Mobile 360px horizontal overflow:', overflow);
  console.log('Mobile page errors:', errors2.length);
} finally {
  await browser.close();
  server.close();
}
