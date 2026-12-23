// Create a clean repository zip without node_modules, build outputs, or secrets.
// Uses `git archive` so only tracked repository files are packaged.
// Usage: node scripts/make-zip.mjs

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const outZip = path.join(process.cwd(), 'deliverables', 'SafeCross-repo.zip');
fs.mkdirSync(path.dirname(outZip), { recursive: true });

execFileSync('git', ['archive', '--format=zip', '--prefix=SafeCross/', '--output', outZip, 'HEAD'], {
  stdio: 'inherit',
});

const stat = fs.statSync(outZip);
console.log(`Created ${outZip} (${(stat.size / (1024 * 1024)).toFixed(2)} MB, tracked files only — no node_modules or secrets)`);
