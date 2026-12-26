// Continuous screen recording of the running SafeCross static build (out/)
// with a visible cursor ring, then burns in captions from deliverables/demo-script.md
// in a dedicated 72 px bottom strip (no narration, no TTS).
// Usage: node scripts/record-demo.mjs

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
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
// Clean old raw webm files
for (const f of fs.readdirSync(videoDir)) {
  if (f.endsWith('.webm')) fs.unlinkSync(path.join(videoDir, f));
}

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
    await page.waitForTimeout(400);
    await loc.click();
  }
}

try {
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.waitForTimeout(10000); // 0:00-0:10: overview

  // Click top flagged site on Ghaziabad
  await moveAndClick('.site-name-btn');
  await page.waitForTimeout(12000); // 0:10-0:22: problem on real flagged site

  // Switch across Rural NH-9, Rural NH-58, Bhubaneswar, back to Ghaziabad
  const tabs = page.locator('.area-tab');
  const count = await tabs.count();
  for (let i = 1; i < count; i++) {
    const box = await tabs.nth(i).boundingBox();
    if (box) await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 15 });
    await tabs.nth(i).click();
    await page.waitForTimeout(7000);
  }
  await tabs.nth(0).click();
  await page.waitForTimeout(6000);

  // Open Assumptions panel
  await moveAndClick('.assumptions-panel button');
  await page.waitForTimeout(10000);

  // Toggle "Checked on ground" checkbox on first item
  await moveAndClick('.site-card input[type="checkbox"]');
  await page.waitForTimeout(5000);

  // Hover Export buttons
  const csvBtn = page.locator('button:has-text("Export CSV")').first();
  const csvBox = await csvBtn.boundingBox();
  if (csvBox) await page.mouse.move(csvBox.x + csvBox.width / 2, csvBox.y + csvBox.height / 2, { steps: 15 });
  await page.waitForTimeout(8000);
} finally {
  await context.close();
  await browser.close();
  server.close();
}

const rawFiles = fs.readdirSync(videoDir).filter((f) => f.endsWith('.webm'));
if (rawFiles.length === 0) throw new Error('No recorded .webm file found');
const rawVideo = path.join(videoDir, rawFiles[0]);

// Build SRT from deliverables/demo-script.md
const scriptLines = fs
  .readFileSync(path.join(process.cwd(), 'deliverables', 'demo-script.md'), 'utf8')
  .split(/\r?\n/)
  .map((l) => l.match(/^\d+\.\s+`(.+)`$/)?.[1])
  .filter(Boolean);

const probe = execFileSync(
  'ffprobe',
  ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', rawVideo],
  { encoding: 'utf8' }
).trim();
const durationSec = Math.min(118, Math.max(10, Number(probe) || 75));
const step = durationSec / scriptLines.length;

function fmtSrt(sec) {
  const ms = Math.round(sec * 1000);
  const h = String(Math.floor(ms / 3600000)).padStart(2, '0');
  const m = String(Math.floor((ms % 3600000) / 60000)).padStart(2, '0');
  const s = String(Math.floor((ms % 60000) / 1000)).padStart(2, '0');
  const rem = String(ms % 1000).padStart(3, '0');
  return `${h}:${m}:${s},${rem}`;
}

const srtContent = scriptLines
  .map((text, idx) => `${idx + 1}\n${fmtSrt(idx * step)} --> ${fmtSrt((idx + 1) * step)}\n${text}\n`)
  .join('\n');

const srtPath = path.join(videoDir, 'captions.srt');
fs.writeFileSync(srtPath, srtContent, 'utf8');

const outMp4 = path.join(process.cwd(), 'deliverables', 'SafeCross-Demo.mp4');
const srtEscaped = srtPath.replace(/\\/g, '/').replace(/:/g, '\\:');
const vf = `pad=iw:ih+72:0:0:color=#141517,subtitles='${srtEscaped}':force_style='Alignment=2,MarginV=16,Fontsize=17,PrimaryColour=&HFFFFFF&,OutlineColour=&H141517&,BorderStyle=1'`;

execFileSync(
  'ffmpeg',
  ['-y', '-i', rawVideo, '-t', '118', '-vf', vf, '-c:v', 'libx264', '-preset', 'medium', '-crf', '22', '-an', outMp4],
  { stdio: 'inherit' }
);

const mp4Stat = fs.statSync(outMp4);
console.log(`Built ${outMp4} (${(mp4Stat.size / (1024 * 1024)).toFixed(2)} MB, ${durationSec.toFixed(1)}s)`);
