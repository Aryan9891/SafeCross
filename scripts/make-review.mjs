// Generate validation/review.csv with 15 random rows (fixed seed 20261225)
// from validation/agent_labels.csv for human review. Leaves reviewer columns empty.
// Usage: node scripts/make-review.mjs

import fs from 'node:fs/promises';
import path from 'node:path';

export const REVIEW_SEED = 20261225;

function createRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWithRng(arr, rng) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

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
  const agentPath = path.join(process.cwd(), 'validation', 'agent_labels.csv');
  const raw = (await fs.readFile(agentPath, 'utf8')).replace(/^\uFEFF/, '');
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const headers = parseCsvLine(lines[0]);
  const rows = lines.slice(1).map((line) => {
    const vals = parseCsvLine(line);
    const obj = {};
    headers.forEach((h, i) => (obj[h] = (vals[i] ?? '').trim()));
    return obj;
  });

  const rng = createRng(REVIEW_SEED);
  const picked = shuffleWithRng(rows, rng)
    .slice(0, 15)
    .sort((a, b) => Number(a.random_order) - Number(b.random_order));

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
    'agent_crossing_present',
    'agent_generator_present',
    'agent_notes',
    'labeled_by',
    'reviewer_decision',
    'reviewer_crossing_present',
    'reviewer_generator_present',
    'reviewer_notes',
  ];

  const outRows = picked.map((r) => [
    r.random_order,
    r.site_id,
    r.name,
    r.generator_type,
    r.road_name,
    r.lat,
    r.lon,
    r.google_maps_sat_url,
    r.osm_url,
    r.map_url,
    r.street_level_30m,
    r.crossing_present,
    r.generator_present,
    r.notes,
    r.labeled_by,
    '', // reviewer_decision (agree/disagree)
    '', // reviewer_crossing_present (Y/N/unclear)
    '', // reviewer_generator_present (Y/N/unclear)
    '', // reviewer_notes
  ]);

  const csvOut =
    [
      outHeaders.map(csvCell).join(','),
      ...outRows.map((row) => row.map(csvCell).join(',')),
    ].join('\n') + '\n';

  const outPath = path.join(process.cwd(), 'validation', 'review.csv');
  await fs.writeFile(outPath, csvOut, 'utf8');
  console.log(`Created ${outPath} (15 random rows, fixed seed ${REVIEW_SEED}, reviewer columns empty)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
