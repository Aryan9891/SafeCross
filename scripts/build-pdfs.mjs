// Build Idea Submission PDF (8 points) and Pitch Deck PDF (<=10 slides, real screenshots only)
// Usage: node scripts/build-pdfs.mjs

import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';

const DELIVERABLES_DIR = path.join(process.cwd(), 'deliverables');

async function imgDataUri(relPath) {
  const buf = await fs.readFile(path.join(process.cwd(), relPath));
  return `data:image/png;base64,${buf.toString('base64')}`;
}

function buildIdeaHtml() {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>SafeCross — Idea Submission</title>
<style>
  @page { size: A4; margin: 16mm 18mm; }
  body {
    font-family: "Segoe UI", Arial, sans-serif;
    color: #141517;
    background: #fff;
    font-size: 10.2pt;
    line-height: 1.45;
    margin: 0;
  }
  .header {
    border-bottom: 2px solid #141517;
    padding-bottom: 8px;
    margin-bottom: 12px;
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
  }
  h1 { margin: 0; font-size: 17pt; letter-spacing: 0.03em; text-transform: uppercase; }
  .meta { font-size: 8.5pt; color: #55585f; text-align: right; }
  .notice {
    border: 1px solid #141517;
    background: #f6f5f0;
    padding: 7px 10px;
    font-size: 9pt;
    margin-bottom: 12px;
  }
  h2 {
    font-size: 10.8pt;
    text-transform: uppercase;
    letter-spacing: 0.03em;
    border-left: 4px solid #c8371b;
    padding-left: 8px;
    margin: 12px 0 4px;
  }
  p, ul { margin: 4px 0; }
  ul { padding-left: 18px; }
  code { font-family: Consolas, monospace; font-size: 9pt; background: #f0eee5; padding: 1px 4px; }
  .placeholder {
    border: 1px dashed #c8371b;
    background: #faebe7;
    padding: 6px 8px;
    font-size: 9.2pt;
    margin: 4px 0;
  }
</style>
</head>
<body>
  <div class="header">
    <div>
      <h1>SafeCross — Idea Submission</h1>
      <div style="font-size:9.5pt;color:#55585f;">Road Safety Innovation Challenge and Hackathon 2027</div>
    </div>
    <div class="meta">
      Aryan Sachin · B.Tech CSE, 3rd Year<br/>
      BIT Mesra, Off-Campus Deoghar (Solo)
    </div>
  </div>

  <div class="notice">
    <strong>Scope Notice:</strong> SafeCross screens pedestrian crossing infrastructure gaps from static OpenStreetMap snapshots. It <strong>does NOT predict crashes</strong>. Flagged sites are candidate gaps to verify on imagery or on the ground.
  </div>

  <h2>1. Theme</h2>
  <p><strong>Theme 2: Protecting Two-Wheeler Riders and Pedestrians.</strong> SafeCross focuses strictly on pedestrian crossing safety beside fast roads; navigation and traffic-flow features with no safety outcome are out of scope.</p>

  <h2>2. Problem Definition</h2>
  <p>Schools, hospitals, clinics, bus stops, markets, colleges, and places of worship across Indian cities and highways frequently sit directly beside high-speed roads without a mapped pedestrian crossing, signal, footbridge, or underpass nearby. Municipal and highway engineers lack a fast, zero-cost way to screen long corridors and prioritize which sites need field inspection first.</p>

  <h2>3. Road Users and Place</h2>
  <p><strong>Road users:</strong> Pedestrians (students, patients, commuters, market visitors) and two-wheeler riders who interact with sudden mid-block crossings on fast roads.</p>
  <p><strong>Study areas (4 static OpenStreetMap snapshots):</strong></p>
  <ul>
    <li><strong>Urban (Ghaziabad):</strong> Built-up fast arterials including Vaishali, Vasundhara, Indirapuram, GT Road, and NH-9 urban edge.</li>
    <li><strong>Rural Highway (NH-9, Dasna–Pilkhuwa–Hapur):</strong> ~26 km highway corridor outside the dense city.</li>
    <li><strong>Rural Highway (NH-58, Muradnagar–Modinagar):</strong> ~12 km highway corridor with roadside settlements.</li>
    <li><strong>Second Urban Region (Bhubaneswar):</strong> Urban fast roads (Janpath, NH-16, Sachivalaya Marg, Lewis Road), validated via map imagery only.</li>
  </ul>

  <h2>4. Proposed Solution</h2>
  <p>SafeCross is an open-source (MIT License), deterministic screening web application (Next.js, TypeScript, Leaflet) that <strong>runs from saved snapshots; no AI model; no API key; map tiles need internet</strong> (road geometry and site markers remain visible if tiles are unavailable). For each pedestrian generator within <code>50 m</code> of an eligible at-grade fast road (<code>trunk</code>, <code>primary</code>, <code>secondary</code>, or <code>maxspeed &ge; 50 km/h</code>; excluding <code>motorway</code>, <code>motorway_link</code>, bridges, tunnels, <code>layer &gt; 0</code>, and flyovers), it checks for a mapped crossing, signal, footbridge, or underpass within <code>100 m</code> along the road (with a <code>100 m</code> straight-line fallback for split carriageways). Sites with no crossing are ranked into a survey work list with CSV, GeoJSON, and printable PDF exports.</p>

  <h2>5. Novelty</h2>
  <ul>
    <li><strong>At-grade road matching for Indian corridors:</strong> Filters out <code>motorway</code>/<code>motorway_link</code> ways, bridges, tunnels, <code>layer &gt; 0</code>, and flyovers, and merges same-type duplicate generators within <code>30 m</code> so elevated highways do not create false-positive matches.</li>
    <li><strong>Explicit handling of sparse OpenStreetMap tags:</strong> Labels whether speed comes from an OSM <code>maxspeed</code> tag or a road-class proxy, excludes <code>sidewalk</code> tags from scoring when 96–100% are missing, and shows a per-site data-confidence score.</li>
    <li><strong>Reproducible validation &amp; field-ready exports:</strong> Combines static snapshots, fixed-seed blinded sampling, Wilson 95% CI evaluation, and one-click CSV/GeoJSON/printable PDF survey sheets.</li>
  </ul>

  <h2>6. Road Safety Impact (Target Outcome &amp; Pilot Measurement)</h2>
  <p><strong>Target outcome:</strong> Help municipal and highway engineers turn unranked corridors into a prioritized field-verification list so zebra crossings, pedestrian signals, refuge islands, or speed-calming measures are installed at high-exposure gaps.</p>
  <p><strong>Does not prove crash reduction:</strong> Screening infrastructure gaps does <em>not</em> prove fewer crashes. A real-world pilot with a municipal corporation or PWD/NHAI division would measure impact via: (a) field confirmation rate of flagged gaps, (b) number of verified sites receiving crossing treatments, and (c) before-and-after pedestrian conflict / yielding observations and police FIR crash-record tracking over 12–24 months.</p>

  <h2>7. Evidence</h2>
  <p><strong>Problem scale (per the hackathon brief, 2024 data):</strong> Pedestrians account for <strong>20.6%</strong> of road deaths, two-wheeler occupants account for <strong>46.2%</strong>, and ages <strong>18 to 45</strong> account for <strong>66.1%</strong>. Official MoRTH report link: <em>TO VERIFY</em>.</p>
  <p><strong>Engine logic test:</strong> 8 of 10 covered sites became flagged after removing their nearest crossing (<strong>80.0%</strong>, Wilson 95% CI <code>49.0%–94.3%</code>; Ghaziabad <code>3/5</code>, Rural NH-9 <code>1/1</code>, Rural NH-58 <code>1/1</code>, Bhubaneswar <code>3/3</code>); the other 2 still had a second mapped crossing within 100 m, which is expected behaviour. Logic test on the engine&rsquo;s own data; real-world accuracy was not measured.</p>
  <div class="placeholder">
    <strong>RESULTS TO COME:</strong> The AI-assisted pass found no usable open imagery (Mapillary token not set; Wikimedia Commons returned no conclusive hits), so all 68 AI labels were <code>unclear</code> and produced no accuracy figures. Results from the author&rsquo;s manual imagery/field checks (<code>validation/manual_labels.csv</code>, joined with frozen <code>validation/sample.csv</code>, seed <code>20261223</code>; not a full ground survey) will be inserted here after labelling.
  </div>

  <h2>8. Feasibility &amp; Deployment</h2>
  <p><strong>Who deploys it:</strong> Municipal road-safety cells, Smart City traffic units, state PWD divisions, or NHAI corridor safety engineers.</p>
  <p><strong>What it takes:</strong> A static web host (or local Node.js environment) and periodic Overpass API snapshot refreshes; code is MIT-licensed and map data is <code>&copy; OpenStreetMap contributors</code> (ODbL). No paid APIs, GPUs, or proprietary datasets. Crossing treatment unit cost: <em>TO VERIFY — awaiting official published PWD/NHAI schedule of rates citation.</em></p>
</body>
</html>`;
}

function buildDeckHtml(desktopUri, mobileUri) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>SafeCross — Pitch Deck</title>
<style>
  @page { size: 1280px 720px; margin: 0; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: "Segoe UI", Arial, sans-serif;
    color: #141517;
    background: #f6f5f0;
  }
  .slide {
    width: 1280px;
    height: 720px;
    padding: 44px 56px;
    page-break-after: always;
    position: relative;
    background-color: #f6f5f0;
    background-image:
      linear-gradient(to right, #e5e2d8 1px, transparent 1px),
      linear-gradient(to bottom, #e5e2d8 1px, transparent 1px);
    background-size: 32px 32px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .slide:last-child { page-break-after: auto; }
  .slide-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    border-bottom: 2px solid #141517;
    padding-bottom: 10px;
  }
  .kicker {
    font-family: Consolas, monospace;
    font-size: 14px;
    font-weight: 700;
    color: #c8371b;
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }
  .slide-num { font-family: Consolas, monospace; font-size: 14px; color: #55585f; }
  h1 { font-size: 42px; margin: 16px 0 10px; line-height: 1.15; }
  h2 { font-size: 30px; margin: 12px 0 14px; line-height: 1.2; }
  p, li { font-size: 20px; line-height: 1.45; }
  ul { margin: 8px 0; padding-left: 26px; }
  li { margin-bottom: 8px; }
  .box {
    background: #fbfaf6;
    border: 1.5px solid #141517;
    padding: 18px 22px;
  }
  .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; align-items: start; }
  .placeholder {
    border: 2px dashed #c8371b;
    background: #faebe7;
    padding: 18px 22px;
    font-size: 20px;
  }
  .shot-frame {
    border: 1.5px solid #141517;
    background: #fff;
    padding: 6px;
    display: inline-block;
  }
  .shot-frame img { display: block; max-width: 100%; height: auto; }
  .footer {
    border-top: 1px solid #c9c5b8;
    padding-top: 8px;
    font-size: 13px;
    color: #55585f;
    display: flex;
    justify-content: space-between;
  }
</style>
</head>
<body>

  <!-- Slide 1: Starts with Novelty -->
  <section class="slide">
    <div class="slide-top">
      <span class="kicker">01 · Novelty</span>
      <span class="slide-num">SAFECROSS · 1 / 9</span>
    </div>
    <div>
      <h1>SafeCross: Transparent Crossing-Gap Screening for Indian Roads</h1>
      <p style="font-size:21px;color:#55585f;margin-bottom:20px;">Theme 2: Protecting Two-Wheeler Riders and Pedestrians · Road Safety Innovation Challenge 2027</p>
      <div class="grid-2">
        <div class="box">
          <strong>What is different</strong>
          <ul>
            <li>Excludes <code>motorway</code>, bridges, tunnels, <code>layer &gt; 0</code>, and flyovers so generators match at-grade roads; merges duplicate generators within <code>30 m</code>.</li>
            <li>Labels <code>maxspeed</code> tag vs. road-class proxy and drops missing <code>sidewalk</code> tags from scoring.</li>
          </ul>
        </div>
        <div class="box">
          <strong>Reproducible engineering</strong>
          <ul>
            <li>Runs from saved snapshots; no AI model; no API key; map tiles need internet.</li>
            <li>Includes fixed-seed validation, Wilson 95% CI evaluation, and CSV/GeoJSON/PDF exports.</li>
          </ul>
        </div>
      </div>
    </div>
    <div class="footer"><span>Screens infrastructure gaps; does NOT predict crashes.</span><span>MIT License (code) · &copy; OpenStreetMap contributors (ODbL)</span></div>
  </section>

  <!-- Slide 2: Problem -->
  <section class="slide">
    <div class="slide-top">
      <span class="kicker">02 · Problem &amp; Road Users</span>
      <span class="slide-num">SAFECROSS · 2 / 9</span>
    </div>
    <div>
      <h2>Pedestrian Generators Beside Fast Roads Lack Mapped Crossings</h2>
      <div class="grid-2">
        <div class="box">
          <ul>
            <li>Schools, hospitals, bus stops, markets, colleges, and temples sit within 50 m of fast arterials and highways.</li>
            <li>Mid-block crossings endanger pedestrians and two-wheeler riders who must brake or swerve suddenly.</li>
            <li>Engineers lack a fast, free screening list before dispatching field survey teams.</li>
          </ul>
        </div>
        <div class="box">
          <strong>Road-Death Burden (per the hackathon brief, 2024 data)</strong>
          <ul>
            <li>Pedestrians: <strong>20.6%</strong> of road deaths</li>
            <li>Two-wheeler occupants: <strong>46.2%</strong></li>
            <li>Ages 18 to 45: <strong>66.1%</strong></li>
          </ul>
          <p style="margin-top:8px;font-size:16px;color:#55585f;">Official MoRTH report link: <em>TO VERIFY</em></p>
        </div>
      </div>
    </div>
    <div class="footer"><span>Ghaziabad · Rural NH-9 · Rural NH-58 · Bhubaneswar</span><span>SafeCross</span></div>
  </section>

  <!-- Slide 3: Solution (Real Desktop Screenshot - Large) -->
  <section class="slide" style="padding:28px 40px;">
    <div class="slide-top">
      <span class="kicker">03 · Solution (Running App)</span>
      <span class="slide-num">SAFECROSS · 3 / 9</span>
    </div>
    <div style="flex:1;display:flex;flex-direction:column;justify-content:center;align-items:center;margin:8px 0;">
      <h2 style="margin:0 0 10px;align-self:flex-start;font-size:26px;">Engineer&rsquo;s Survey Map + Ranked Work List (1920&times;1080)</h2>
      <div class="shot-frame" style="width:100%;max-height:540px;display:flex;justify-content:center;align-items:center;overflow:hidden;">
        <img src="${desktopUri}" alt="SafeCross 1920x1080 desktop view" style="width:100%;max-height:526px;object-fit:contain;" />
      </div>
    </div>
    <div class="footer"><span>Real screenshot from running static build · Runs from saved snapshots; map tiles need internet</span><span>https://safecross-three.vercel.app</span></div>
  </section>

  <!-- Slide 4: How It Works -->
  <section class="slide">
    <div class="slide-top">
      <span class="kicker">04 · Technical Method</span>
      <span class="slide-num">SAFECROSS · 4 / 9</span>
    </div>
    <div>
      <h2>Transparent Geometry &amp; 100-Point Priority Score</h2>
      <div class="grid-2">
        <div class="box">
          <strong>Crossing-Gap Rule</strong>
          <ul>
            <li>At-grade <code>trunk/primary/secondary</code> or <code>maxspeed &ge; 50 km/h</code> (excludes <code>motorway</code>, bridges, tunnels, flyovers).</li>
            <li>Same-type generators merged within <code>30 m</code>; matched within <code>50 m</code> of road.</li>
            <li>Checks <code>100 m</code> along-road (<code>&le;30 m</code> from way) + <code>100 m</code> straight-line fallback.</li>
          </ul>
        </div>
        <div class="box">
          <strong>Priority Score Weights</strong>
          <ul>
            <li>Road class / speed: up to <strong>40 pts</strong></li>
            <li>Generator type (school 30, hospital 26, bus stop 22): up to <strong>30 pts</strong></li>
            <li>No mapped crossing &le;100 m: <strong>20 pts</strong></li>
            <li>Data confidence (<code>maxspeed</code>, name, <code>lanes</code>): up to <strong>10 pts</strong></li>
          </ul>
        </div>
      </div>
    </div>
    <div class="footer"><span>13/13 unit tests passing (edge cases, fixtures, sanity check, fallback, exports)</span><span>SafeCross</span></div>
  </section>

  <!-- Slide 5: Current Stage (Real 360px Mobile Screenshot - Large) -->
  <section class="slide" style="padding:32px 48px;">
    <div class="slide-top">
      <span class="kicker">05 · Current Stage</span>
      <span class="slide-num">SAFECROSS · 5 / 9</span>
    </div>
    <div style="flex:1;display:grid;grid-template-columns:1.35fr 0.85fr;gap:28px;align-items:center;">
      <div class="box" style="padding:24px 26px;">
        <strong style="font-size:22px;">Working PoC Deployed</strong>
        <ul style="margin-top:12px;">
          <li>Static Next.js + TypeScript + Leaflet app live on Vercel.</li>
          <li>Runs from saved snapshots (2 urban, 2 rural highway); no API key; map tiles need internet (vector geometry stays visible if offline).</li>
          <li>Exports: CSV, GeoJSON, and printable PDF field survey sheet.</li>
          <li>In-memory &ldquo;Checked on ground&rdquo; box tested at <code>360 px</code> width with zero horizontal overflow.</li>
        </ul>
      </div>
      <div style="display:flex;justify-content:center;align-items:center;">
        <div class="shot-frame" style="padding:6px;">
          <img src="${mobileUri}" alt="SafeCross 360px mobile view" style="height:535px;width:auto;" />
        </div>
      </div>
    </div>
    <div class="footer"><span>Real screenshot at 360x800 (0 horizontal overflow)</span><span>SafeCross</span></div>
  </section>

  <!-- Slide 6: Road Safety Impact -->
  <section class="slide">
    <div class="slide-top">
      <span class="kicker">06 · Road Safety Impact</span>
      <span class="slide-num">SAFECROSS · 6 / 9</span>
    </div>
    <div>
      <h2>From Corridor Screening to Targeted Field Action</h2>
      <div class="box" style="margin-bottom:16px;">
        <strong>What SafeCross Does NOT Claim</strong>
        <p style="margin-top:6px;">SafeCross screens infrastructure gaps; it <strong>does NOT predict crashes</strong> or prove crash reduction on its own. Flagged sites are candidate gaps to verify.</p>
      </div>
      <div class="box">
        <strong>How a Pilot Would Measure Safety Impact</strong>
        <ul>
          <li><strong>Step 1 (Verification):</strong> Share of flagged sites confirmed on the ground as lacking safe crossings.</li>
          <li><strong>Step 2 (Treatment):</strong> Number of confirmed high-priority sites receiving zebra markings, signals, or refuge islands.</li>
          <li><strong>Step 3 (Outcome):</strong> Before/after pedestrian conflict counts, vehicle yielding rates, and 12–24 month police crash-record tracking.</li>
        </ul>
      </div>
    </div>
    <div class="footer"><span>Target outcome: faster, evidence-backed crossing prioritization</span><span>SafeCross</span></div>
  </section>

  <!-- Slide 7: Feasibility & Scalability -->
  <section class="slide">
    <div class="slide-top">
      <span class="kicker">07 · Feasibility, Adoption &amp; Scalability</span>
      <span class="slide-num">SAFECROSS · 7 / 9</span>
    </div>
    <div>
      <h2>Who Deploys It and What It Takes</h2>
      <div class="grid-2">
        <div class="box">
          <strong>Deployment &amp; Cost</strong>
          <ul>
            <li><strong>Operators:</strong> Municipal road-safety engineers, Smart City cells, PWD, and NHAI corridor teams.</li>
            <li><strong>Runtime cost:</strong> Zero AI/API fees; static hosting + periodic Overpass snapshot updates.</li>
            <li><strong>Intervention cost:</strong> <em>TO VERIFY — awaiting official published PWD/NHAI crossing rate.</em></li>
          </ul>
        </div>
        <div class="box">
          <strong>Scalability</strong>
          <ul>
            <li>Works on any city or highway corridor covered by OpenStreetMap—already tested across two Indian regions (NCR/UP and Odisha).</li>
            <li>Adding a new corridor requires only a bounding box and running <code>npm run fetch-osm</code>.</li>
          </ul>
        </div>
      </div>
    </div>
    <div class="footer"><span>Code: MIT License · Map data: &copy; OpenStreetMap contributors (ODbL)</span><span>SafeCross</span></div>
  </section>

  <!-- Slide 8: Results & Limits -->
  <section class="slide">
    <div class="slide-top">
      <span class="kicker">08 · Results &amp; Honest Limits</span>
      <span class="slide-num">SAFECROSS · 8 / 9</span>
    </div>
    <div>
      <h2>Validation &amp; Known Failure Modes</h2>
      <div class="box" style="margin-bottom:14px;">
        <strong>Automated Recovery Logic Test</strong>
        <p style="margin:6px 0 0;font-size:18px;">8 of 10 covered sites became flagged after removing their nearest crossing (<strong>80.0%</strong>, Wilson 95% CI <code>49.0%–94.3%</code>; Ghaziabad <code>3/5</code>, Rural NH-9 <code>1/1</code>, Rural NH-58 <code>1/1</code>, Bhubaneswar <code>3/3</code>); the other 2 still had a second mapped crossing within 100 m, which is expected behaviour. Logic test on the engine&rsquo;s own data; real-world accuracy was not measured.</p>
      </div>
      <div class="placeholder" style="margin-bottom:14px;">
        <strong>RESULTS TO COME:</strong> The AI-assisted pass found no usable open imagery, so all 68 AI labels were <code>unclear</code>. Manual checks (<code>validation/manual_labels.csv</code>, seed <code>20261223</code>; not a ground survey) will be added after labelling.
      </div>
      <div class="box">
        <strong>Known Limitations</strong>
        <ul>
          <li>Unmapped crossings in OSM can produce false positives (why flagged = candidate gap to verify).</li>
          <li>Missing <code>maxspeed</code> and <code>sidewalk</code> tags require transparent class-proxy assumptions.</li>
          <li>Small number of unflagged OSM sites limits false-negative estimation.</li>
        </ul>
      </div>
    </div>
    <div class="footer"><span>Honest reporting of failures and sample limits</span><span>SafeCross</span></div>
  </section>

  <!-- Slide 9: Team & Roadmap -->
  <section class="slide">
    <div class="slide-top">
      <span class="kicker">09 · Team &amp; Roadmap</span>
      <span class="slide-num">SAFECROSS · 9 / 9</span>
    </div>
    <div>
      <h2>Team &amp; Next Steps</h2>
      <div class="grid-2">
        <div class="box">
          <strong>Team (Solo)</strong>
          <p style="margin-top:8px;"><strong>Aryan Sachin</strong><br/>B.Tech CSE, 3rd Year<br/>BIT Mesra, Off-Campus Deoghar</p>
          <p style="margin-top:12px;font-size:17px;color:#55585f;">Repo: github.com/Aryan9891/SafeCross</p>
        </div>
        <div class="box">
          <strong>Roadmap</strong>
          <ul>
            <li><strong>23 Dec:</strong> Frozen OSM snapshots, engine, tests, static deploy.</li>
            <li><strong>24 Dec:</strong> Complete 68-site validation &amp; evaluate precision.</li>
            <li><strong>25 Dec:</strong> Finalize docs, 2-min demo video &amp; submit.</li>
            <li><strong>Post-Hackathon:</strong> Pilot survey export with municipal engineers.</li>
          </ul>
        </div>
      </div>
    </div>
    <div class="footer"><span>Thank you</span><span>SafeCross · 2027 Challenge</span></div>
  </section>

</body>
</html>`;
}

async function main() {
  await fs.mkdir(DELIVERABLES_DIR, { recursive: true });
  const desktopUri = await imgDataUri('deliverables/screenshots/desktop-1920x1080.png');
  const mobileUri = await imgDataUri('deliverables/screenshots/mobile-360x800.png');

  const browser = await chromium.launch({
    executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    headless: true,
  });

  try {
    // 1. Idea Submission PDF
    const p1 = await browser.newPage();
    await p1.setContent(buildIdeaHtml(), { waitUntil: 'load' });
    const ideaPath = path.join(DELIVERABLES_DIR, 'SafeCross-Idea-Submission.pdf');
    await p1.pdf({ path: ideaPath, format: 'A4', printBackground: true });
    await p1.close();

    // 2. Pitch Deck PDF
    const p2 = await browser.newPage();
    await p2.setContent(buildDeckHtml(desktopUri, mobileUri), { waitUntil: 'load' });
    const deckPath = path.join(DELIVERABLES_DIR, 'SafeCross-Pitch-Deck.pdf');
    await p2.pdf({
      path: deckPath,
      width: '1280px',
      height: '720px',
      printBackground: true,
      margin: { top: 0, right: 0, bottom: 0, left: 0 },
    });
    await p2.close();

    const s1 = await fs.stat(ideaPath);
    const s2 = await fs.stat(deckPath);
    console.log(`Built ${ideaPath} (${Math.round(s1.size / 1024)} KB)`);
    console.log(`Built ${deckPath} (${Math.round(s2.size / 1024)} KB, 9 slides)`);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
