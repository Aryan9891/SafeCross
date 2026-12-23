// AI-assisted blinded labelling from validation/blind.csv ONLY.
// Permitted sources:
//   1. Saved OpenStreetMap element tags (data/*.json)
//   2. Wikimedia Commons Geosearch API (open CC/PD imagery, no key needed)
//   3. Mapillary Graph API v4 (only if MAPILLARY_TOKEN env var is provided)
// Never scrapes Google Maps/Street View. Never guesses crossing_present without imagery.
// Usage: node scripts/ai-label-blind.mjs

import fs from 'node:fs/promises';
import path from 'node:path';

function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else {
      if (ch === '"') inQuotes = true;
      else if (ch === ',') {
        out.push(cur);
        cur = '';
      } else {
        cur += ch;
      }
    }
  }
  out.push(cur);
  return out;
}

function csvCell(val) {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function loadOsmElementTags() {
  const map = new Map();
  const files = ['ghaziabad.json', 'rural-nh9.json', 'rural-nh58.json', 'bhubaneswar.json'];
  for (const f of files) {
    try {
      const snap = JSON.parse(await fs.readFile(path.join(process.cwd(), 'data', f), 'utf8'));
      for (const g of snap.generators || []) {
        map.set(`${g.type}/${g.id}`, g.tags || {});
      }
    } catch {}
  }
  return map;
}

async function queryWikimediaCommons(lat, lon) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const url = `https://commons.wikimedia.org/w/api.php?action=query&list=geosearch&gscoord=${lat}|${lon}&gsradius=100&gslimit=2&gsnamespace=6&format=json`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'SafeCross/1.0 (https://github.com/Aryan9891/SafeCross)' },
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    const hit = data?.query?.geosearch?.[0];
    if (!hit) return null;
    return {
      title: hit.title,
      dist: Math.round(hit.dist),
      url: `https://commons.wikimedia.org/wiki/${encodeURIComponent(hit.title.replace(/ /g, '_'))}`,
    };
  } catch {
    return null;
  }
}

async function queryMapillary(lat, lon, token) {
  if (!token) return null;
  const d = 0.0008; // ~85 m box
  const bbox = `${lon - d},${lat - d},${lon + d},${lat + d}`;
  try {
    const url = `https://graph.mapillary.com/images?access_token=${encodeURIComponent(token)}&fields=id,thumb_1024_url,captured_at&bbox=${bbox}&limit=3`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    const img = data?.data?.[0];
    if (!img) return null;
    return {
      id: img.id,
      capturedAt: img.captured_at ? new Date(img.captured_at).toISOString().slice(0, 10) : 'unknown',
      url: `https://www.mapillary.com/app/?pKey=${img.id}`,
    };
  } catch {
    return null;
  }
}

async function main() {
  const blindPath = path.join(process.cwd(), 'validation', 'blind.csv');
  const raw = await fs.readFile(blindPath, 'utf8');
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const headers = parseCsvLine(lines[0]);
  const rows = lines.slice(1).map((line) => {
    const vals = parseCsvLine(line);
    const obj = {};
    headers.forEach((h, i) => (obj[h] = (vals[i] ?? '').trim()));
    return obj;
  });

  const osmTagsMap = await loadOsmElementTags();
  const mapillaryToken = process.env.MAPILLARY_TOKEN || '';
  console.log(
    `Labelling ${rows.length} blinded sites (Mapillary token: ${mapillaryToken ? 'SET' : 'NOT SET — crossing_present will be marked unclear without street-level imagery'})...`
  );

  const outHeaders = [
    'random_order',
    'site_id',
    'name',
    'generator_type',
    'road_name',
    'lat',
    'lon',
    'osm_url',
    'map_url',
    'crossing_present',
    'generator_present',
    'confidence',
    'evidence_source',
    'evidence_link',
    'evidence_reason',
    'labeled_by',
  ];

  const outRows = [];
  let mapillaryHits = 0;
  let commonsHits = 0;

  // Query in batches of 10 with 2.5s timeout so 68 sites finish in ~5-10 seconds
  for (let i = 0; i < rows.length; i += 10) {
    const batch = rows.slice(i, i + 10);
    const results = await Promise.all(
      batch.map(async (r) => {
        const mapillary = await queryMapillary(Number(r.lat), Number(r.lon), mapillaryToken);
        const commons = mapillary ? null : await queryWikimediaCommons(r.lat, r.lon);
        return { r, mapillary, commons };
      })
    );

    for (const { r, mapillary, commons } of results) {
      if (mapillary) mapillaryHits++;
      if (commons) commonsHits++;

      // Never infer generator_present or crossing_present from the OSM record that created the sample.
      const generatorPresent = 'unclear';
      const crossingPresent = 'unclear';
      const confidence = 'low';
      let evidenceSource = '';
      let evidenceLink = r.map_url;
      let evidenceReason = '';

      if (mapillary) {
        evidenceSource = `Mapillary API (${mapillary.capturedAt})`;
        evidenceLink = mapillary.url;
        evidenceReason = `Mapillary image (${mapillary.capturedAt}) found; not yet visually verified -> crossing_present=unclear, generator_present=unclear.`;
      } else if (commons) {
        evidenceSource = `Wikimedia Commons (${commons.dist}m)`;
        evidenceLink = commons.url;
        evidenceReason = `Wikimedia Commons photo ${commons.dist}m away is inconclusive for road crossing or generator -> both marked unclear.`;
      } else {
        evidenceSource = mapillaryToken
          ? 'Mapillary API (no image <=85m)'
          : 'No open imagery (MAPILLARY_TOKEN not set)';
        evidenceLink = r.map_url;
        evidenceReason = 'No usable open imagery available -> crossing_present=unclear, generator_present=unclear.';
      }

      outRows.push([
        r.random_order,
        r.site_id,
        r.name,
        r.generator_type,
        r.road_name,
        r.lat,
        r.lon,
        r.osm_url,
        r.map_url,
        crossingPresent,
        generatorPresent,
        confidence,
        evidenceSource,
        evidenceLink,
        evidenceReason,
        'AI-assisted',
      ]);
    }
  }

  const csvOut =
    [
      outHeaders.map(csvCell).join(','),
      ...outRows.map((row) => row.map(csvCell).join(',')),
    ].join('\n') + '\n';

  const outPath = path.join(process.cwd(), 'validation', 'ai_labels.csv');
  await fs.writeFile(outPath, csvOut, 'utf8');
  console.log(
    `Saved ${outPath} (${outRows.length} rows; Mapillary hits: ${mapillaryHits}; Wikimedia Commons hits: ${commonsHits})`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
