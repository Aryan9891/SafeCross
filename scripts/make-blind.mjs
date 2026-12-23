// Create validation/blind.csv from validation/sample.csv with NO flags, scores, or crossing distances.
// Usage: node scripts/make-blind.mjs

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

async function main() {
  const inPath = path.join(process.cwd(), 'validation', 'sample.csv');
  const raw = await fs.readFile(inPath, 'utf8');
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const headers = parseCsvLine(lines[0]);

  const idx = (col) => headers.indexOf(col);
  const blindHeaders = [
    'random_order',
    'site_id',
    'name',
    'generator_type',
    'road_name',
    'lat',
    'lon',
    'osm_url',
    'map_url',
  ];

  const outRows = lines.slice(1).map((line) => {
    const vals = parseCsvLine(line);
    return blindHeaders.map((h) => vals[idx(h)] ?? '');
  });

  const csvOut = [
    blindHeaders.map(csvCell).join(','),
    ...outRows.map((r) => r.map(csvCell).join(',')),
  ].join('\n') + '\n';

  const outPath = path.join(process.cwd(), 'validation', 'blind.csv');
  await fs.writeFile(outPath, csvOut, 'utf8');
  console.log(`Created ${outPath} (${outRows.length} blinded rows, no flags/scores/distances)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
