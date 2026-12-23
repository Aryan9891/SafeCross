// Create validation/manual_labels.csv from validation/blind.csv (no flag, score, or distance columns).
// If MAPILLARY_TOKEN is set in the shell, queries Mapillary API for nearest images within 30 m
// and adds their links in `mapillary_nearest_30m` for the user to view (without labelling).
// Usage: node scripts/make-manual-labels.mjs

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

async function queryMapillary30m(lat, lon, token) {
  if (!token) return '';
  const dLat = 0.00027; // ~30 m
  const dLon = 0.00031; // ~30 m at ~20-28 deg N
  const bbox = `${lon - dLon},${lat - dLat},${lon + dLon},${lat + dLat}`;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const url = `https://graph.mapillary.com/images?access_token=${encodeURIComponent(token)}&fields=id,captured_at&bbox=${bbox}&limit=3`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return '';
    const data = await res.json();
    const imgs = data?.data || [];
    return imgs.map((img) => `https://www.mapillary.com/app/?pKey=${img.id}`).join(' | ');
  } catch {
    return '';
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

  rows.sort((a, b) => Number(a.random_order) - Number(b.random_order));

  const token = process.env.MAPILLARY_TOKEN || '';
  console.log(
    `Creating validation/manual_labels.csv (${rows.length} rows; MAPILLARY_TOKEN: ${token ? 'SET — looking up <=30m images' : 'NOT SET'})...`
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
    'mapillary_nearest_30m',
    'crossing_present',
    'generator_present',
    'method',
    'notes',
  ];

  const outRows = [];
  for (let i = 0; i < rows.length; i += 10) {
    const batch = rows.slice(i, i + 10);
    const links = await Promise.all(
      batch.map((r) => queryMapillary30m(Number(r.lat), Number(r.lon), token))
    );
    batch.forEach((r, idx) => {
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
        links[idx],
        '', // crossing_present (Y/N/unclear)
        '', // generator_present (Y/N/unclear)
        '', // method (satellite/street-level/field)
        '', // notes
      ]);
    });
  }

  const csvOut =
    [
      outHeaders.map(csvCell).join(','),
      ...outRows.map((row) => row.map(csvCell).join(',')),
    ].join('\n') + '\n';

  const outPath = path.join(process.cwd(), 'validation', 'manual_labels.csv');
  await fs.writeFile(outPath, csvOut, 'utf8');
  console.log(`Saved ${outPath} (${outRows.length} rows, ready for manual labelling)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
