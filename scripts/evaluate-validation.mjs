// Evaluate validation labels:
// 1. Prints AI browser agent table under "AGENT LABELS (UNREVIEWED, NOT VALIDATED; do not quote)"
// 2. Joins blind validation/review.csv (15 sites) with agent_labels.csv & sample.csv at eval time,
//    reporting agreement rate (with counts + Wilson 95% CI), unclear count, and human results.
// Usage: npm run evaluate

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

function printReport(heading, joinedRows) {
  console.log(`\n============================================================`);
  console.log(heading);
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
  const agentBySite = new Map(labelRows.map((r) => [r.site_id, r]));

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

  printReport('AGENT LABELS (UNREVIEWED, NOT VALIDATED; do not quote)', agentJoined);

  const reviewRel = reviewArg || 'validation/review.csv';
  const reviewPath = path.resolve(process.cwd(), reviewRel);
  try {
    const reviewRows = await readCsv(reviewPath);
    const reviewedRows = reviewRows.filter(
      (r) => r.reviewer_crossing_present !== '' || r.reviewer_generator_present !== ''
    );

    let exactAgree = 0;
    let crossingAgree = 0;
    let generatorAgree = 0;
    let humanUnclear = 0;

    for (const rev of reviewedRows) {
      const ag = agentBySite.get(rev.site_id);
      const rCross = (rev.reviewer_crossing_present || '').toLowerCase();
      const rGen = (rev.reviewer_generator_present || '').toLowerCase();
      if (rCross === 'unclear' || rGen === 'unclear') humanUnclear++;

      if (ag) {
        const aCross = (ag.crossing_present || '').toLowerCase();
        const aGen = (ag.generator_present || '').toLowerCase();
        if (rCross && rCross === aCross) crossingAgree++;
        if (rGen && rGen === aGen) generatorAgree++;
        if (rCross === aCross && rGen === aGen) exactAgree++;
      }
    }

    const nRev = reviewedRows.length;
    console.log(`\n============================================================`);
    console.log(`HUMAN REVIEW (${reviewRel}, blind 15-site check)`);
    console.log(`============================================================`);
    console.log(`Reviewed rows: ${nRev}/${reviewRows.length}`);
    console.log(`Human labelled unclear (crossing or generator): ${humanUnclear}`);
    if (nRev > 0) {
      const exactCi = wilson95(exactAgree, nRev);
      const crossCi = wilson95(crossingAgree, nRev);
      const genCi = wilson95(generatorAgree, nRev);
      console.log(
        `Overall agreement (both crossing & generator): ${((exactAgree / nRev) * 100).toFixed(1)}% (${exactAgree}/${nRev}), Wilson 95% CI: ${exactCi.formatted}`
      );
      console.log(
        `Crossing agreement: ${((crossingAgree / nRev) * 100).toFixed(1)}% (${crossingAgree}/${nRev}), Wilson 95% CI: ${crossCi.formatted}`
      );
      console.log(
        `Generator agreement: ${((generatorAgree / nRev) * 100).toFixed(1)}% (${generatorAgree}/${nRev}), Wilson 95% CI: ${genCi.formatted}`
      );

      const user15Joined = reviewedRows
        .map((rev) => {
          const meta = sampleBySite.get(rev.site_id) || rev;
          return {
            ...meta,
            crossing_present: rev.reviewer_crossing_present || '',
            generator_present: rev.reviewer_generator_present || '',
          };
        })
        .filter((r) => r.area_id);

      printReport(`HUMAN REVIEW RESULTS (${reviewRel}, n=${user15Joined.length})`, user15Joined);
    } else {
      console.log('Agreement on 15 sites: Pending (0/15 reviewed)');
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
