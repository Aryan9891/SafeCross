// Compute real validation precision & failure breakdown from validation/sample.csv
// Usage: node scripts/evaluate-validation.mjs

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

function summarizeGroup(rows) {
  const flagged = rows.filter((r) => r.sample_group === 'flagged');
  const unflagged = rows.filter((r) => r.sample_group === 'unflagged');

  const labeledFlagged = flagged.filter((r) => r.crossing_present || r.generator_present);
  const unclearFlagged = flagged.filter(
    (r) => r.crossing_present.toLowerCase() === 'unclear'
  );
  const decisiveFlagged = flagged.filter((r) => {
    const cp = r.crossing_present.toLowerCase();
    return cp === 'y' || cp === 'n';
  });

  // True Positive: flagged site where generator_present === 'Y' AND crossing_present === 'N'
  const truePositives = decisiveFlagged.filter(
    (r) =>
      r.crossing_present.toLowerCase() === 'n' &&
      r.generator_present.toLowerCase() === 'y'
  );
  // False positives
  const unmappedCrossings = decisiveFlagged.filter(
    (r) => r.crossing_present.toLowerCase() === 'y'
  );
  const wrongGenerator = decisiveFlagged.filter(
    (r) =>
      r.crossing_present.toLowerCase() === 'n' &&
      r.generator_present.toLowerCase() === 'n'
  );
  const missingSpeedAmongFailures = [...unmappedCrossings, ...wrongGenerator].filter(
    (r) => r.speed_source === 'road_class_proxy'
  );

  const precision =
    decisiveFlagged.length > 0
      ? ((truePositives.length / decisiveFlagged.length) * 100).toFixed(1) + '%'
      : 'N/A';

  const fieldVisited = rows.filter((r) => r.field_photo.trim() !== '').length;

  return {
    totalRows: rows.length,
    flaggedTotal: flagged.length,
    flaggedLabeled: labeledFlagged.length,
    flaggedUnclear: unclearFlagged.length,
    flaggedDecisive: decisiveFlagged.length,
    truePositives: truePositives.length,
    precision,
    falsePositives_unmappedCrossing: unmappedCrossings.length,
    falsePositives_wrongGenerator: wrongGenerator.length,
    failuresWithMissingMaxspeed: missingSpeedAmongFailures.length,
    unflaggedTotal: unflagged.length,
    fieldVisitedCount: fieldVisited,
  };
}

async function main() {
  const csvPath = path.join(process.cwd(), 'validation', 'sample.csv');
  const raw = await fs.readFile(csvPath, 'utf8');
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    console.error('validation/sample.csv has no data rows.');
    process.exit(1);
  }

  const headers = parseCsvLine(lines[0]);
  const records = lines.slice(1).map((line) => {
    const vals = parseCsvLine(line);
    const obj = {};
    headers.forEach((h, i) => {
      obj[h] = (vals[i] ?? '').trim();
    });
    return obj;
  });

  const anyLabeled = records.some(
    (r) => r.crossing_present !== '' || r.generator_present !== ''
  );
  if (!anyLabeled) {
    console.log(
      'No manual labels found yet in validation/sample.csv (crossing_present / generator_present are empty).'
    );
    console.log(`Total rows ready for labelling: ${records.length}`);
    return;
  }

  console.log('\n=== Overall Validation Summary ===');
  console.table([summarizeGroup(records)]);

  console.log('\n=== Urban vs Rural ===');
  const byKind = {};
  for (const kind of ['urban', 'rural']) {
    byKind[kind] = summarizeGroup(records.filter((r) => r.area_kind === kind));
  }
  console.table(byKind);

  console.log('\n=== Per-Area Breakdown ===');
  const areaIds = [...new Set(records.map((r) => r.area_id))];
  const byArea = {};
  for (const id of areaIds) {
    byArea[id] = summarizeGroup(records.filter((r) => r.area_id === id));
  }
  console.table(byArea);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
