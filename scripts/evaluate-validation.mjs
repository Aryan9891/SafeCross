// Compute real validation precision (with Wilson 95% CI) & failure breakdown.
// Supports partially labelled validation/sample.csv (evaluates only labelled rows and reports n).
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

/**
 * Wilson score 95% confidence interval for a binomial proportion k / n.
 */
function wilson95(k, n) {
  if (n <= 0) return { low: 0, high: 0, formatted: 'N/A' };
  const z = 1.96;
  const p = k / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p) + z2 / (4 * n)) / n)) / denom;
  const low = Math.max(0, center - half);
  const high = Math.min(1, center + half);
  return {
    low,
    high,
    formatted: `${(low * 100).toFixed(1)}%–${(high * 100).toFixed(1)}%`,
  };
}

function summarizeGroup(rows) {
  const flagged = rows.filter((r) => r.sample_group === 'flagged');
  const unflagged = rows.filter((r) => r.sample_group === 'unflagged');

  // Partially labelled support: only count rows with crossing_present or generator_present filled
  const flaggedLabelled = flagged.filter(
    (r) => r.crossing_present !== '' || r.generator_present !== ''
  );
  const flaggedUnclear = flaggedLabelled.filter(
    (r) => r.crossing_present.toLowerCase() === 'unclear'
  );
  const flaggedDecisive = flaggedLabelled.filter((r) => {
    const cp = r.crossing_present.toLowerCase();
    return cp === 'y' || cp === 'n';
  });

  // True positive: flagged site where generator_present === 'Y' AND crossing_present === 'N'
  const truePositives = flaggedDecisive.filter(
    (r) =>
      r.crossing_present.toLowerCase() === 'n' &&
      r.generator_present.toLowerCase() === 'y'
  );
  const unmappedCrossings = flaggedDecisive.filter(
    (r) => r.crossing_present.toLowerCase() === 'y'
  );
  const generatorFailures = flaggedDecisive.filter(
    (r) => r.generator_present.toLowerCase() === 'n'
  );

  const nDecisive = flaggedDecisive.length;
  const tp = truePositives.length;
  const precisionPct =
    nDecisive > 0 ? `${((tp / nDecisive) * 100).toFixed(1)}% (${tp}/${nDecisive})` : 'N/A (n=0)';
  const ci = wilson95(tp, nDecisive);

  // Unflagged checks
  const unflaggedLabelled = unflagged.filter(
    (r) => r.crossing_present !== '' || r.generator_present !== ''
  );
  const unflaggedMissingCrossing = unflaggedLabelled.filter(
    (r) => r.crossing_present.toLowerCase() === 'n'
  );

  const fieldVisited = rows.filter((r) => (r.field_photo ?? '').trim() !== '').length;

  return {
    rowsInSample: rows.length,
    flaggedLabelled_n: flaggedLabelled.length,
    flaggedUnclear: flaggedUnclear.length,
    flaggedDecisive_n: nDecisive,
    flaggedPrecision: precisionPct,
    wilson95CI: ci.formatted,
    unmappedCrossing_FP: unmappedCrossings.length,
    generatorPresent_N: generatorFailures.length,
    unflaggedLabelled_n: unflaggedLabelled.length,
    unflaggedActuallyLackCrossing: unflaggedMissingCrossing.length,
    fieldVisited,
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

  const labelledCount = records.filter(
    (r) => r.crossing_present !== '' || r.generator_present !== ''
  ).length;

  if (labelledCount === 0) {
    console.log(
      `No manual labels found yet in validation/sample.csv (0/${records.length} rows labelled).`
    );
    return;
  }

  console.log(`\nEvaluating ${labelledCount}/${records.length} labelled rows (partial-file safe):`);

  console.log('\n=== Overall ===');
  console.table([summarizeGroup(records)]);

  console.log('\n=== Urban vs Rural ===');
  const byKind = {};
  for (const kind of ['urban', 'rural']) {
    byKind[kind] = summarizeGroup(records.filter((r) => r.area_kind === kind));
  }
  console.table(byKind);

  console.log('\n=== Per-Area ===');
  const areaIds = [...new Set(records.map((r) => r.area_id))];
  const byArea = {};
  for (const id of areaIds) {
    byArea[id] = summarizeGroup(records.filter((r) => r.area_id === id));
  }
  console.table(byArea);

  console.log(
    '\nNOTE: The unflagged sample (10 sites total across all 4 areas) is too small to estimate a reliable false-negative rate.'
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
