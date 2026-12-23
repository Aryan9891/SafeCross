// Generate validation/review.csv from validation/ai_labels.csv:
// includes ALL low-confidence or unclear sites, plus 15 sites chosen at random with fixed seed 20261224.
// Usage: node scripts/make-review.mjs

import fs from 'node:fs/promises';
import path from 'node:path';

export const REVIEW_SEED = 20261224;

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
  const aiPath = path.join(process.cwd(), 'validation', 'ai_labels.csv');
  const raw = await fs.readFile(aiPath, 'utf8');
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const headers = parseCsvLine(lines[0]);
  const rows = lines.slice(1).map((line) => {
    const vals = parseCsvLine(line);
    const obj = {};
    headers.forEach((h, i) => (obj[h] = (vals[i] ?? '').trim()));
    return obj;
  });

  const rng = createRng(REVIEW_SEED);
  const random15Ids = new Set(
    shuffleWithRng(rows, rng)
      .slice(0, 15)
      .map((r) => r.site_id)
  );

  const selected = [];
  for (const r of rows) {
    const isLowOrUnclear =
      r.confidence.toLowerCase() === 'low' ||
      r.crossing_present.toLowerCase() === 'unclear' ||
      r.generator_present.toLowerCase() === 'unclear';
    const isRandom15 = random15Ids.has(r.site_id);
    if (!isLowOrUnclear && !isRandom15) continue;

    const reason =
      isLowOrUnclear && isRandom15
        ? 'low_or_unclear+random_15'
        : isLowOrUnclear
        ? 'low_or_unclear'
        : 'random_15';

    selected.push([
      r.random_order,
      r.site_id,
      r.name,
      r.generator_type,
      r.road_name,
      r.lat,
      r.lon,
      r.osm_url,
      r.map_url,
      r.crossing_present,
      r.generator_present,
      r.confidence,
      r.evidence_source,
      r.evidence_link,
      r.evidence_reason,
      reason,
      '', // reviewer_decision (agree/disagree)
      '', // reviewer_crossing_present (Y/N/unclear)
      '', // reviewer_generator_present (Y/N/unclear)
      '', // reviewer_notes
    ]);
  }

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
    'ai_crossing_present',
    'ai_generator_present',
    'ai_confidence',
    'evidence_source',
    'evidence_link',
    'evidence_reason',
    'review_reason',
    'reviewer_decision',
    'reviewer_crossing_present',
    'reviewer_generator_present',
    'reviewer_notes',
  ];

  const csvOut =
    [
      outHeaders.map(csvCell).join(','),
      ...selected.map((row) => row.map(csvCell).join(',')),
    ].join('\n') + '\n';

  const outPath = path.join(process.cwd(), 'validation', 'review.csv');
  await fs.writeFile(outPath, csvOut, 'utf8');
  console.log(
    `Created ${outPath} (${selected.length} rows: all low/unclear sites + 15 seeded random-check sites, seed ${REVIEW_SEED})`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
