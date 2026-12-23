// Fetch OSM snapshots via Overpass API and save to data/<area>.json
// Usage: node scripts/fetch-osm.mjs [--only=bhubaneswar]

import fs from 'node:fs/promises';
import path from 'node:path';

export const AREAS = [
  {
    id: 'ghaziabad',
    name: 'Ghaziabad (Urban)',
    kind: 'urban',
    bbox: [28.625, 77.330, 28.695, 77.465],
    notes: 'Ghaziabad urban fast roads including Vaishali, Vasundhara, Indirapuram, GT Road, Ambedkar Rd, and NH-9 urban edge.',
  },
  {
    id: 'rural-nh9',
    name: 'Rural NH-9 (Dasna–Pilkhuwa–Hapur)',
    kind: 'rural',
    bbox: [28.665, 77.520, 28.745, 77.790],
    notes: 'NH-9 corridor east of Ghaziabad toward Hapur (~26 km).',
  },
  {
    id: 'rural-nh58',
    name: 'Rural NH-58 (Muradnagar–Modinagar)',
    kind: 'rural',
    bbox: [28.765, 77.485, 28.855, 77.600],
    notes: 'NH-58 (Delhi–Meerut Road) corridor from Muradnagar to Modinagar (~12 km).',
  },
  {
    id: 'bhubaneswar',
    name: 'Bhubaneswar (Urban)',
    kind: 'urban',
    bbox: [20.245, 85.800, 20.315, 85.865],
    notes: 'Central Bhubaneswar fast roads (Janpath, NH-16, Sachivalaya Marg, Lewis Rd).',
  },
];

const ENDPOINTS = [
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass-api.de/api/interpreter',
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function queryOverpass(ql, label) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    for (const url of ENDPOINTS) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 45000);
        const res = await fetch(url, {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
            'User-Agent': 'SafeCross/1.0 (https://github.com/Aryan9891/SafeCross)',
          },
          body: 'data=' + encodeURIComponent(ql),
        });
        clearTimeout(timer);
        const text = await res.text();
        if (!res.ok) {
          console.error(`  [${label}] HTTP ${res.status} from ${url}`);
          continue;
        }
        return JSON.parse(text);
      } catch (err) {
        console.error(`  [${label}] Error from ${url}: ${err.message}`);
      }
    }
    await sleep(2500 * attempt);
  }
  throw new Error(`Failed Overpass query for ${label}`);
}

async function fetchArea(area) {
  const b = area.bbox.join(',');
  console.log(`\nFetching ${area.name} [${b}]...`);

  const roadsClassQl = `[out:json][timeout:45];way["highway"~"^(trunk|primary|secondary|trunk_link|primary_link|secondary_link)$"](${b});out geom;`;
  const roadsClassRes = await queryOverpass(roadsClassQl, `${area.id}:roads-class`);
  await sleep(1500);

  let roadsSpeedEls = [];
  try {
    const roadsSpeedQl = `[out:json][timeout:30];way["highway"]["maxspeed"](${b});out geom;`;
    const roadsSpeedRes = await queryOverpass(roadsSpeedQl, `${area.id}:roads-speed`);
    roadsSpeedEls = roadsSpeedRes.elements;
  } catch {
    console.warn(`  [${area.id}] maxspeed-only road query timed out; proceeding with trunk/primary/secondary ways`);
  }
  const roadMap = new Map();
  for (const r of [...roadsClassRes.elements, ...roadsSpeedEls]) {
    roadMap.set(r.id, r);
  }
  const roads = Array.from(roadMap.values());
  console.log(`  roads: ${roads.length} ways`);
  await sleep(1500);

  const genQl = `[out:json][timeout:45];(nwr["amenity"~"^(school|hospital|clinic|marketplace|college|university|place_of_worship)$"](${b});node["highway"="bus_stop"](${b});node["public_transport"="platform"](${b}););out center;`;
  const genRes = await queryOverpass(genQl, `${area.id}:generators`);
  console.log(`  generators: ${genRes.elements.length} elements`);
  await sleep(1500);

  const crsQl = `[out:json][timeout:45];(node["highway"="crossing"](${b});node["highway"="traffic_signals"](${b});node["crossing"](${b});way["highway"="footway"]["footway"="crossing"](${b});way["bridge"]["highway"~"^(footway|pedestrian|steps)$"](${b});way["tunnel"]["highway"~"^(footway|pedestrian|steps)$"](${b}););out center;`;
  const crsRes = await queryOverpass(crsQl, `${area.id}:crossings`);
  console.log(`  crossings/signals/bridges/tunnels: ${crsRes.elements.length} elements`);

  const snapshot = {
    area,
    fetchedAt: new Date().toISOString(),
    attribution: '© OpenStreetMap contributors (ODbL)',
    roads,
    generators: genRes.elements,
    crossings: crsRes.elements,
  };

  const outPath = path.join(process.cwd(), 'data', `${area.id}.json`);
  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await fs.writeFile(outPath, JSON.stringify(snapshot, null, 2), 'utf8');
  console.log(`  Saved ${outPath}`);
  return snapshot;
}

async function main() {
  const onlyList = (process.argv.find((a) => a.startsWith('--only='))?.split('=')[1] ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const manifest = [];
  for (const area of AREAS) {
    if (onlyList.length > 0 && !onlyList.includes(area.id)) {
      try {
        const existing = JSON.parse(await fs.readFile(path.join(process.cwd(), 'data', `${area.id}.json`), 'utf8'));
        manifest.push({
          id: area.id,
          name: area.name,
          kind: area.kind,
          bbox: area.bbox,
          fetchedAt: existing.fetchedAt,
          counts: {
            roads: existing.roads.length,
            generators: existing.generators.length,
            crossings: existing.crossings.length,
          },
        });
      } catch {}
      continue;
    }
    const snap = await fetchArea(area);
    manifest.push({
      id: area.id,
      name: area.name,
      kind: area.kind,
      bbox: area.bbox,
      fetchedAt: snap.fetchedAt,
      counts: {
        roads: snap.roads.length,
        generators: snap.generators.length,
        crossings: snap.crossings.length,
      },
    });
  }
  await fs.writeFile(
    path.join(process.cwd(), 'data', 'manifest.json'),
    JSON.stringify({ attribution: '© OpenStreetMap contributors (ODbL)', areas: manifest }, null, 2),
    'utf8'
  );
  console.log('\nSaved data/manifest.json');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
