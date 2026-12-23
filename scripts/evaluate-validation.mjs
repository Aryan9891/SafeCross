// Evaluate validation labels (supports sample.csv, ai_labels.csv, and optional review.csv).
// Always labels which source each number comes from.
// Usage:
//   node scripts/evaluate-validation.mjs
//   node scripts/evaluate-validation.mjs --labels=validation/ai_labels.csv --review=validation/review.csv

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

async function readCsv(filePath) {
  const raw = await fs.readFile(filePath, 'utf8');
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const headers = parseCsvLine(lines[0]);
  return lines.slice(1).map((line) => {
    const vals = parseCsvLine(line);
    const obj = {};
    headers.forEach((h, i) => {
      obj[h] = (vals[i] ?? '').trim();
    });
    return obj;
  });
}

function wilson95(k, n) {
  if (n <= 0) return { formatted: 'N/A' };
  const z = 1.96;
  const p = k / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p) + z2 / (4 * n)) / n)) / denom;
  const low = Math.max(0, center - half);
  const high = Math.min(1, center + half);
  return { formatted: `${(low * 100).toFixed(1)}%–${(high * 100).toFixed(1)}%` };
}

function summarizeGroup(rows) {
  const flagged = rows.filter((r) => r.sample_group === 'flagged');
  const unflagged = rows.filter((r) => r.sample_group === 'unflagged');

  const flaggedLabelled = flagged.filter(
    (r) => r.crossing_present !== '' || r.generator_present !== ''
  );
  const flaggedUnclear = flaggedLabelled.filter(
    (r) =>
      r.crossing_present.toLowerCase() === 'unclear' ||
      r.generator_present.toLowerCase() === 'unclear'
  );
  const flaggedDecisive = flaggedLabelled.filter((r) => {
    const cp = r.crossing_present.toLowerCase();
    const gp = r.generator_present.toLowerCase();
    return (cp === 'y' || cp === 'n') && (gp === 'y' || gp === 'n' || gp === '');
  });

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

  const unflaggedLabelled = unflagged.filter(
    (r) => r.crossing_present !== '' || r.generator_present !== ''
  );
  const unflaggedMissingCrossing = unflaggedLabelled.filter(
    (r) => r.crossing_present.toLowerCase() === 'n'
  );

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
  };
}

function printReport(sourceLabel, joinedRows) {
  console.log(`\n============================================================`);
  console.log(`SOURCE: ${sourceLabel}`);
  console.log(`============================================================`);
  console.log('\n--- Overall ---');
  console.table([summarizeGroup(joinedRows)]);

  console.log('\n--- Urban vs Rural ---');
  const byKind = {};
  for (const kind of ['urban', 'rural']) {
    byKind[kind] = summarizeGroup(joinedRows.filter((r) => r.area_kind === kind));
  }
  console.table(byKind);

  console.log('\n--- Per-Area ---');
  const areaIds = [...new Set(joinedRows.map((r) => r.area_id))];
  const byArea = {};
  for (const id of areaIds) {
    byArea[id] = summarizeGroup(joinedRows.filter((r) => r.area_id === id));
  }
  console.table(byArea);
}

async function main() {
  const labelsArg = process.argv.find((a) => a.startsWith('--labels='))?.split('=')[1];
  const reviewArg = process.argv.find((a) => a.startsWith('--review='))?.split('=')[1];

  const samplePath = path.join(process.cwd(), 'validation', 'sample.csv');
  const sampleRows = await readCsv(samplePath);
  const sampleBySite = new Map(sampleRows.map((r) => [r.site_id, r]));

  const labelsRel = labelsArg || 'validation/manual_labels.csv';
  const labelsPath = path.resolve(process.cwd(), labelsRel);
  const labelRows = await readCsv(labelsPath);

  const aiJoined = labelRows
    .map((l) => {
      const meta = sampleBySite.get(l.site_id) || l;
      return {
        ...meta,
        crossing_present: l.crossing_present ?? '',
        generator_present: l.generator_present ?? '',
        method: l.method ?? '',
        labeled_by: l.labeled_by || 'manual',
      };
    })
    .filter((r) => r.area_id);

  const anyLabelled = aiJoined.some(
    (r) => r.crossing_present !== '' || r.generator_present !== ''
  );
  if (!anyLabelled) {
    console.log(`No labels found yet in ${labelsRel} (0/${aiJoined.length} rows labelled).`);
    return;
  }

  printReport(`Labels file (${labelsRel}, joined with validation/sample.csv at eval time)`, aiJoined);

  const methods = [...new Set(aiJoined.map((r) => r.method).filter(Boolean))];
  if (methods.length > 0) {
    console.log(`\n--- Breakdown by Method (${labelsRel}) ---`);
    const byMethod = {};
    for (const m of methods) {
      byMethod[m] = summarizeGroup(aiJoined.filter((r) => r.method === m));
    }
    console.table(byMethod);
  }

  if (reviewArg) {
    const reviewPath = path.resolve(process.cwd(), reviewArg);
    const reviewRows = await readCsv(reviewPath);
    const reviewBySite = new Map(reviewRows.map((r) => [r.site_id, r]));

    const reviewedRows = reviewRows.filter((r) => r.reviewer_decision !== '');
    const changedRows = reviewedRows.filter(
      (r) => r.reviewer_decision.toLowerCase() === 'disagree'
    );
    const random15 = reviewedRows.filter((r) =>
      r.review_reason.includes('random_15')
    );
    const random15Agree = random15.filter(
      (r) => r.reviewer_decision.toLowerCase() === 'agree'
    );

    console.log(`\n--- Human Review Summary (${reviewArg}) ---`);
    console.log(`Reviewed rows: ${reviewedRows.length}/${reviewRows.length}`);
    console.log(`Labels changed (disagree): ${changedRows.length}`);
    console.log(
      `Agreement rate on random-15 check: ${
        random15.length > 0
          ? `${((random15Agree.length / random15.length) * 100).toFixed(1)}% (${random15Agree.length}/${random15.length})`
          : 'Pending (0/15 reviewed)'
      }`
    );

    if (reviewedRows.length > 0) {
      const merged = aiJoined.map((r) => {
        const rev = reviewBySite.get(r.site_id);
        if (!rev || rev.reviewer_decision === '') return r;
        if (rev.reviewer_decision.toLowerCase() === 'disagree') {
          return {
            ...r,
            crossing_present: rev.reviewer_crossing_present || r.crossing_present,
            generator_present: rev.reviewer_generator_present || r.generator_present,
          };
        }
        return r;
      });
      printReport(`After human review (${reviewArg})`, merged);
    }
  }

  console.log(
    '\nNOTE: The unflagged sample (10 sites total across all 4 areas) is too small to estimate a reliable false-negative rate.'
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
