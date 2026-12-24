// Evaluate validation labels: reports AI browser agent results (validation/agent_labels.csv),
// human reviewer results on the 15-site random sample (validation/review.csv), and agreement rate.
// Joins with validation/sample.csv ONLY at evaluation time.
// Usage:
//   npm run evaluate
//   node scripts/evaluate-validation.mjs --labels=validation/agent_labels.csv --review=validation/review.csv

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
  const raw = (await fs.readFile(filePath, 'utf8')).replace(/^\uFEFF/, '');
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

  const labelsRel = labelsArg || 'validation/agent_labels.csv';
  const labelsPath = path.resolve(process.cwd(), labelsRel);
  const labelRows = await readCsv(labelsPath);

  const agentJoined = labelRows
    .map((l) => {
      const meta = sampleBySite.get(l.site_id) || l;
      return {
        ...meta,
        crossing_present: l.crossing_present ?? '',
        generator_present: l.generator_present ?? '',
        labeled_by: l.labeled_by || 'unknown',
      };
    })
    .filter((r) => r.area_id);

  const anyLabelled = agentJoined.some(
    (r) => r.crossing_present !== '' || r.generator_present !== ''
  );
  if (!anyLabelled) {
    console.log(`No labels found yet in ${labelsRel} (0/${agentJoined.length} rows labelled).`);
    return;
  }

  const labeledBy = agentJoined.find((r) => r.labeled_by)?.labeled_by || labelsRel;
  printReport(`${labelsRel} [labeled_by: ${labeledBy}]`, agentJoined);

  const reviewRel = reviewArg || 'validation/review.csv';
  const reviewPath = path.resolve(process.cwd(), reviewRel);
  try {
    const reviewRows = await readCsv(reviewPath);
    const reviewedRows = reviewRows.filter((r) => r.reviewer_decision !== '');
    const agreeRows = reviewedRows.filter(
      (r) => r.reviewer_decision.toLowerCase() === 'agree'
    );
    const disagreeRows = reviewedRows.filter(
      (r) => r.reviewer_decision.toLowerCase() === 'disagree'
    );

    console.log(`\n============================================================`);
    console.log(`SOURCE: ${reviewRel} (15-site human review)`);
    console.log(`============================================================`);
    console.log(`Reviewed rows: ${reviewedRows.length}/${reviewRows.length}`);
    console.log(`Labels changed (disagree): ${disagreeRows.length}`);
    console.log(
      `Agreement rate on 15-site review: ${
        reviewedRows.length > 0
          ? `${((agreeRows.length / reviewedRows.length) * 100).toFixed(1)}% (${agreeRows.length}/${reviewedRows.length})`
          : `Pending (0/${reviewRows.length} reviewed)`
      }`
    );

    if (reviewedRows.length > 0) {
      const user15Joined = reviewedRows
        .map((rev) => {
          const meta = sampleBySite.get(rev.site_id) || rev;
          const agreed = rev.reviewer_decision.toLowerCase() === 'agree';
          return {
            ...meta,
            crossing_present: agreed
              ? rev.agent_crossing_present
              : rev.reviewer_crossing_present || rev.agent_crossing_present,
            generator_present: agreed
              ? rev.agent_generator_present
              : rev.reviewer_generator_present || rev.agent_generator_present,
          };
        })
        .filter((r) => r.area_id);

      printReport(`${reviewRel} [Human reviewer results on reviewed subset, n=${user15Joined.length}]`, user15Joined);
    }
  } catch {
    // review.csv optional
  }

  console.log(
    '\nNOTE: The unflagged sample (10 sites total across all 4 areas) is too small to estimate a reliable false-negative rate.'
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
