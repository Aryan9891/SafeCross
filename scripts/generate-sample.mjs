// Generate validation/sample.csv with a fixed random seed (no padding).
// Usage: node scripts/generate-sample.mjs

import fs from 'node:fs/promises';
import path from 'node:path';
import { analyzeSnapshot } from '../src/lib/safecross.ts';

export const SAMPLE_SEED = 20261223;

// Mulberry32 deterministic PRNG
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

function csvCell(val) {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

const TARGETS = [
  { id: 'ghaziabad', maxFlagged: 30 },
  { id: 'rural-nh9', maxFlagged: 20 },
  { id: 'rural-nh58', maxFlagged: 20 },
  { id: 'bhubaneswar', maxFlagged: 10 },
];

async function main() {
  const rng = createRng(SAMPLE_SEED);
  const rows = [];
  const summary = [];

  for (const target of TARGETS) {
    const filePath = path.join(process.cwd(), 'data', `${target.id}.json`);
    const snap = JSON.parse(await fs.readFile(filePath, 'utf8'));
    const { sites } = analyzeSnapshot(snap);

    const flaggedPool = shuffleWithRng(
      sites.filter((s) => s.flagged),
      rng
    );
    const unflaggedPool = shuffleWithRng(
      sites.filter((s) => !s.flagged),
      rng
    );

    const pickedFlagged = flaggedPool.slice(0, target.maxFlagged);
    const pickedUnflagged = unflaggedPool; // ALL unflagged, no padding

    summary.push({
      areaId: target.id,
      availableFlagged: flaggedPool.length,
      sampledFlagged: pickedFlagged.length,
      availableUnflagged: unflaggedPool.length,
      sampledUnflagged: pickedUnflagged.length,
      totalSampled: pickedFlagged.length + pickedUnflagged.length,
    });

    for (const s of [...pickedFlagged, ...pickedUnflagged]) {
      rows.push([
        s.areaId,
        s.areaName,
        s.areaKind,
        s.flagged ? 'flagged' : 'unflagged',
        s.id,
        s.name,
        s.generatorType,
        s.roadName,
        s.roadClass,
        s.speedKmh,
        s.speedSource,
        s.distanceToRoadMeters,
        s.nearestCrossingMeters ?? '',
        s.priority,
        s.score.total,
        s.lat,
        s.lon,
        s.osmUrl,
        s.mapUrl,
        '', // crossing_present (Y/N/unclear)
        '', // generator_present (Y/N)
        '', // field_photo (optional)
        '', // notes
      ]);
    }
  }

  const header = [
    'random_order',
    'area_id',
    'area_name',
    'area_kind',
    'sample_group',
    'site_id',
    'name',
    'generator_type',
    'road_name',
    'road_class',
    'speed_kmh',
    'speed_source',
    'distance_to_road_m',
    'nearest_crossing_m',
    'priority',
    'score',
    'lat',
    'lon',
    'osm_url',
    'map_url',
    'crossing_present',
    'generator_present',
    'field_photo',
    'notes',
  ];

  // Assign seeded random_order 1..N across all sampled rows and sort by it
  const orderPool = shuffleWithRng(
    Array.from({ length: rows.length }, (_, i) => i + 1),
    rng
  );
  const orderedRows = rows
    .map((r, i) => [orderPool[i], ...r])
    .sort((a, b) => a[0] - b[0]);

  const csvLines = [
    header.map(csvCell).join(','),
    ...orderedRows.map((r) => r.map(csvCell).join(',')),
  ];

  const outPath = path.join(process.cwd(), 'validation', 'sample.csv');
  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await fs.writeFile(outPath, csvLines.join('\n') + '\n', 'utf8');

  console.log(`Generated ${outPath} with seed ${SAMPLE_SEED} (${rows.length} total rows):`);
  console.table(summary);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
