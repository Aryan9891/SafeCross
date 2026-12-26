// Record ONE continuous take of the running SafeCross static build (out/)
// timed to deliverables/video-raw/narration.wav (81.21s), with visible cursor,
// burned-in captions synced to the voice in a 96px bottom strip, and muxed audio.
// Output: deliverables/SafeCross-Demo-voice.mp4
// Usage: node scripts/record-voice-demo.mjs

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
const videoDir = path.join(process.cwd(), 'deliverables', 'video-raw-voice');
fs.mkdirSync(videoDir, { recursive: true });
for (const f of fs.readdirSync(videoDir)) {
  if (f.endsWith('.webm')) fs.unlinkSync(path.join(videoDir, f));
}

const wavPath = path.join(process.cwd(), 'deliverables', 'video-raw', 'narration.wav');
if (!fs.existsSync(wavPath)) {
  throw new Error('Missing deliverables/video-raw/narration.wav');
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

async function moveTo(selector) {
  const loc = page.locator(selector).first();
  const box = await loc.boundingBox();
  if (box) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 18 });
  }
  return loc;
}

async function moveAndClick(selector) {
  const loc = await moveTo(selector);
  await page.waitForTimeout(350);
  await loc.click();
}

try {
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.waitForTimeout(5500); // 0:00-0:06: intro

  // 0:06-0:21: click top flagged hospital (#1 City Central Hospital)
  await moveAndClick('.site-name-btn');
  await page.waitForTimeout(14500);

  // 0:21-0:35: switch across Rural NH-9, Rural NH-58, Bhubaneswar, back to Ghaziabad
  const tabs = page.locator('.area-tab');
  const count = await tabs.count();
  for (let i = 1; i < count; i++) {
    const box = await tabs.nth(i).boundingBox();
    if (box) await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 15 });
    await tabs.nth(i).click();
    await page.waitForTimeout(3400);
  }
  await tabs.nth(0).click();
  await page.waitForTimeout(2500);

  // 0:35-0:41: hover summary stats bar
  await moveTo('.stats-strip');
  await page.waitForTimeout(5500);

  // 0:41-0:46: click second site in work list
  const secondBtn = page.locator('.site-name-btn').nth(1);
  const b2 = await secondBtn.boundingBox();
  if (b2) await page.mouse.move(b2.x + b2.width / 2, b2.y + b2.height / 2, { steps: 15 });
  await secondBtn.click();
  await page.waitForTimeout(4500);

  // 0:46-0:57: open Assumptions panel
  await moveAndClick('.assumptions-panel button');
  await page.waitForTimeout(10500);

  // 0:57-1:03: check "Checked on ground" & move to Export CSV
  await moveAndClick('.site-card input[type="checkbox"]');
  await page.waitForTimeout(1500);
  await moveTo('button:has-text("Export CSV")');
  await page.waitForTimeout(4500);

  // 1:03-1:22: hold on full survey view for closing impact lines
  await page.waitForTimeout(19000);
} finally {
  await context.close();
  await browser.close();
  server.close();
}

const rawFiles = fs.readdirSync(videoDir).filter((f) => f.endsWith('.webm'));
if (rawFiles.length === 0) throw new Error('No recorded .webm file found');
const rawVideo = path.join(videoDir, rawFiles[0]);

// Exact voice-synced timestamps verified from narration.wav (81.21s)
const TIMED_CAPTIONS = [
  [0.0, 6.0, 'Across Indian cities and highways, schools, hospitals, and bus stops sit right beside fast roads.'],
  [6.0, 13.5, 'Here is a real flagged hospital on a busy arterial road with no mapped pedestrian crossing within 100 m.'],
  [13.5, 21.0, 'Municipal and highway engineers need a fast, zero-cost way to find these gaps before sending survey teams.'],
  [21.0, 27.5, 'SafeCross runs from saved OpenStreetMap snapshots, with no AI model and no API key required.'],
  [27.5, 35.0, 'It screens four areas: Ghaziabad urban, Rural NH-9, Rural NH-58, and Bhubaneswar urban.'],
  [35.0, 41.0, 'The summary bar reports how many roads lack maxspeed and sidewalk tags instead of hiding missing data.'],
  [41.0, 46.5, 'Clicking a site pans the survey map and shows road class, speed source, and distance to the nearest crossing.'],
  [46.5, 52.0, 'In Assumptions, SafeCross shows its scoring weights, the 100 m fallback rule, and its scope limits.'],
  [52.0, 57.5, 'Flagged means a candidate gap to verify, because a crossing may exist on the ground without being mapped.'],
  [57.5, 63.5, 'Engineers can mark sites checked on ground, and export the work list as CSV, GeoJSON, or a printable PDF.'],
  [63.5, 69.0, 'SafeCross does not predict crashes; it turns open map data into a prioritized field-verification list.'],
  [69.0, 75.0, 'Municipal, PWD, or NHAI teams can deploy it as a static site for free and verify gaps in a ground pilot.'],
  [75.0, 81.3, 'Automated crossing-removal logic tests pass; real-world validation is not yet completed, so no accuracy claim is made.'],
];

function fmtSrt(sec) {
  const ms = Math.round(sec * 1000);
  const h = String(Math.floor(ms / 3600000)).padStart(2, '0');
  const m = String(Math.floor((ms % 3600000) / 60000)).padStart(2, '0');
  const s = String(Math.floor((ms % 60000) / 1000)).padStart(2, '0');
  const rem = String(ms % 1000).padStart(3, '0');
  return `${h}:${m}:${s},${rem}`;
}

const srtContent = TIMED_CAPTIONS
  .map(([s, e, text], idx) => `${idx + 1}\n${fmtSrt(s)} --> ${fmtSrt(e)}\n${text}\n`)
  .join('\n');

const srtPath = path.join(videoDir, 'captions-voice.srt');
fs.writeFileSync(srtPath, srtContent, 'utf8');

const outMp4 = path.join(process.cwd(), 'deliverables', 'SafeCross-Demo-voice.mp4');
const srtEscaped = srtPath.replace(/\\/g, '/').replace(/:/g, '\\:');
const vf = `pad=iw:ih+96:0:0:color=#141517,subtitles='${srtEscaped}':force_style='Alignment=2,MarginV=18,Fontsize=13,PrimaryColour=&HFFFFFF&,OutlineColour=&H141517&,BorderStyle=1'`;

execFileSync(
  'ffmpeg',
  [
    '-y',
    '-i',
    rawVideo,
    '-i',
    wavPath,
    '-vf',
    vf,
    '-c:v',
    'libx264',
    '-preset',
    'medium',
    '-crf',
    '22',
    '-c:a',
    'aac',
    '-b:a',
    '128k',
    '-shortest',
    outMp4,
  ],
  { stdio: 'inherit' }
);

const stat = fs.statSync(outMp4);
console.log(`Built ${outMp4} (${(stat.size / (1024 * 1024)).toFixed(2)} MB)`);
