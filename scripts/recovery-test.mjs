// Automated crossing-removal recovery test (logic test only, NOT real-world accuracy).
// For every covered (unflagged) site in each area snapshot, removes its nearest crossing
// from a temporary in-memory copy of the snapshot and checks if the engine now flags the site.
// Usage: node scripts/recovery-test.mjs

import fs from 'node:fs/promises';
import path from 'node:path';
import {
  analyzeSnapshot,
  classifyCrossing,
  getElementCenter,
  haversineMeters,
} from '../src/lib/safecross.ts';

const AREAS = ['ghaziabad', 'rural-nh9', 'rural-nh58', 'bhubaneswar'];

function wilson95(k, n) {
  if (n <= 0) return 'N/A';
  const z = 1.96;
  const p = k / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p) + z2 / (4 * n)) / n)) / denom;
  const low = Math.max(0, center - half);
  const high = Math.min(1, center + half);
  return `${(low * 100).toFixed(1)}%–${(high * 100).toFixed(1)}%`;
}

async function main() {
  const results = [];
  let totalCovered = 0;
  let totalRecovered = 0;

  for (const id of AREAS) {
    const snapPath = path.join(process.cwd(), 'data', `${id}.json`);
    const snap = JSON.parse(await fs.readFile(snapPath, 'utf8'));
    const { sites } = analyzeSnapshot(snap);
    const coveredSites = sites.filter((s) => !s.flagged);

    let recovered = 0;
    const unrecoveredNotes = [];

    for (const site of coveredSites) {
      // Find the nearest crossing element in the snapshot to this covered site
      let nearestIdx = -1;
      let nearestDist = Infinity;
      snap.crossings.forEach((c, idx) => {
        if (!classifyCrossing(c.tags)) return;
        const center = getElementCenter(c);
        if (!center) return;
        const d = haversineMeters({ lat: site.lat, lon: site.lon }, center);
        if (d < nearestDist) {
          nearestDist = d;
          nearestIdx = idx;
        }
      });

      if (nearestIdx === -1) continue;

      const tempSnap = {
        ...snap,
        crossings: snap.crossings.filter((_, idx) => idx !== nearestIdx),
      };
      const after = analyzeSnapshot(tempSnap);
      const afterSite = after.sites.find((s) => s.id === site.id);
      if (afterSite && afterSite.flagged) {
        recovered++;
      } else {
        unrecoveredNotes.push(`${site.name} (${site.id}): another crossing still within 100m`);
      }
    }

    totalCovered += coveredSites.length;
    totalRecovered += recovered;

    results.push({
      areaId: id,
      coveredSites: coveredSites.length,
      recoveredFlagged: recovered,
      recoveryRate:
        coveredSites.length > 0
          ? `${((recovered / coveredSites.length) * 100).toFixed(1)}% (${recovered}/${coveredSites.length})`
          : 'N/A',
      wilson95CI: wilson95(recovered, coveredSites.length),
      notes: unrecoveredNotes.join('; ') || 'All recovered',
    });
  }

  results.push({
    areaId: 'OVERALL',
    coveredSites: totalCovered,
    recoveredFlagged: totalRecovered,
    recoveryRate:
      totalCovered > 0
        ? `${((totalRecovered / totalCovered) * 100).toFixed(1)}% (${totalRecovered}/${totalCovered})`
        : 'N/A',
    wilson95CI: wilson95(totalRecovered, totalCovered),
    notes: 'Logic test on engine data only; NOT real-world accuracy',
  });

  console.log('\n=== Automated Crossing-Removal Recovery Test (Logic Test Only) ===');
  console.table(results);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
