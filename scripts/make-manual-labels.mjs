// Create validation/manual_labels.csv from validation/blind.csv (no flag, score, or distance columns).
// Adds ready-to-click viewing links:
//   - google_maps_sat_url (zoom 20 satellite)
//   - osm_url & map_url
//   - street_level_30m (nearest Mapillary if MAPILLARY_TOKEN is set, or KartaView <=30m via official API)
// Leaves all label columns completely empty.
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
  const dLat = 0.00027;
  const dLon = 0.00031;
  const bbox = `${lon - dLon},${lat - dLat},${lon + dLon},${lat + dLat}`;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const url = `https://graph.mapillary.com/images?access_token=${encodeURIComponent(token)}&fields=id&bbox=${bbox}&limit=1`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return '';
    const data = await res.json();
    const img = data?.data?.[0];
    return img ? `https://www.mapillary.com/app/?pKey=${img.id}` : '';
  } catch {
    return '';
  }
}

async function queryKartaView30m(lat, lon) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const url = `https://api.kartaview.org/2.0/photo/?lat=${lat}&lng=${lon}&radius=30`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'SafeCross/1.0 (https://github.com/Aryan9891/SafeCross)' },
    });
    clearTimeout(timer);
    if (!res.ok) return '';
    const data = await res.json();
    const p = data?.result?.data?.[0];
    if (!p) return '';
    if (p.sequenceId && p.sequenceIndex !== undefined) {
      return `https://kartaview.org/details/${p.sequenceId}/${p.sequenceIndex}`;
    }
    return p.id ? `https://kartaview.org/map/@${lat},${lon},18z` : '';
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
    `Creating validation/manual_labels.csv (${rows.length} rows; MAPILLARY_TOKEN: ${token ? 'SET' : 'NOT SET'}, checking KartaView <=30m)...`
  );

  const outHeaders = [
    'random_order',
    'site_id',
    'name',
    'generator_type',
    'road_name',
    'lat',
    'lon',
    'google_maps_sat_url',
    'osm_url',
    'map_url',
    'street_level_30m',
    'crossing_present',
    'generator_present',
    'method',
    'notes',
  ];

  const outRows = [];
  let streetHits = 0;

  for (let i = 0; i < rows.length; i += 10) {
    const batch = rows.slice(i, i + 10);
    const links = await Promise.all(
      batch.map(async (r) => {
        const lat = Number(r.lat);
        const lon = Number(r.lon);
        const m = await queryMapillary30m(lat, lon, token);
        if (m) return m;
        return queryKartaView30m(lat, lon);
      })
    );
    batch.forEach((r, idx) => {
      if (links[idx]) streetHits++;
      const satUrl = `https://www.google.com/maps/@?api=1&map_action=map&center=${r.lat},${r.lon}&zoom=20&basemap=satellite`;
      outRows.push([
        r.random_order,
        r.site_id,
        r.name,
        r.generator_type,
        r.road_name,
        r.lat,
        r.lon,
        satUrl,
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
  console.log(
    `Saved ${outPath} (${outRows.length} rows; street-level <=30m hits: ${streetHits}; all label columns empty)`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
