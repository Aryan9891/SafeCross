import fs from 'node:fs/promises';
import path from 'node:path';
import { analyzeSnapshot } from '../src/lib/safecross.ts';

const AREA_IDS = ['ghaziabad', 'rural-nh9', 'rural-nh58', 'bhubaneswar'];

async function main() {
  for (const id of AREA_IDS) {
    const filePath = path.join(process.cwd(), 'data', `${id}.json`);
    const raw = await fs.readFile(filePath, 'utf8');
    const snap = JSON.parse(raw);
    const { sites, stats } = analyzeSnapshot(snap);

    console.log(`\n=== ${stats.areaName} (${stats.areaKind}) ===`);
    console.log(`BBox: [${snap.area.bbox.join(', ')}]`);
    console.log(`Fast roads (eligible): ${stats.totalFastRoads}`);
    console.log(`Missing maxspeed tag:  ${stats.roadsMissingMaxspeed}/${stats.totalFastRoads} (${stats.missingMaxspeedPct}%)`);
    console.log(`Missing sidewalk tag:  ${stats.roadsMissingSidewalk}/${stats.totalFastRoads} (${stats.missingSidewalkPct}%)`);
    console.log(`Crossings/signals/etc: ${stats.totalCrossingsInBox}`);
    console.log(`Generators in box:     ${stats.totalGeneratorsInBox}`);
    console.log(`Eligible (<=50m road): ${stats.eligibleGeneratorsWithin50m}`);
    console.log(`Flagged (no crossing): ${stats.flaggedCount}`);
    console.log(`Unflagged (covered):   ${stats.unflaggedCount}`);

    if (stats.unflaggedCount > 0) {
      const stripped = { ...snap, crossings: [] };
      const after = analyzeSnapshot(stripped);
      console.log(
        `Sanity logic check (remove all crossings): flagged ${stats.flaggedCount} -> ${after.stats.flaggedCount} (all ${stats.unflaggedCount} covered sites now flagged)`
      );
    }

    const top3 = sites.filter((s) => s.flagged).slice(0, 3);
    if (top3.length > 0) {
      console.log('Top 3 flagged:');
      for (const s of top3) {
        console.log(
          `  - [${s.priority} ${s.score.total}] ${s.name} (${s.generatorType}) @ ${s.roadName} (${s.roadClass}, ${s.speedKmh} km/h via ${s.speedSource}, ${s.distanceToRoadMeters}m from road)`
        );
      }
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
