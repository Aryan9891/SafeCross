import fs from 'node:fs';
import path from 'node:path';
import { analyzeSnapshot } from './safecross';
import type { AreaStats, OsmLatLon, OsmSnapshot, ScreenedSite } from './types';

export interface RoadSegmentView {
  id: number;
  name: string;
  roadClass: string;
  speedKmh: number;
  speedSource: string;
  geometry: OsmLatLon[];
}

export interface CrossingPointView {
  id: string;
  lat: number;
  lon: number;
  kind: string;
}

export interface AreaBundle {
  areaId: string;
  areaName: string;
  areaKind: 'urban' | 'rural';
  bbox: [number, number, number, number];
  fetchedAt: string;
  notes?: string;
  stats: AreaStats;
  sites: ScreenedSite[];
  roads: RoadSegmentView[];
  crossings: CrossingPointView[];
}

const AREA_ORDER = ['ghaziabad', 'rural-nh9', 'rural-nh58', 'bhubaneswar'];

export function loadAllAreaBundles(): AreaBundle[] {
  const dataDir = path.join(process.cwd(), 'data');
  const bundles: AreaBundle[] = [];

  for (const id of AREA_ORDER) {
    const filePath = path.join(dataDir, `${id}.json`);
    if (!fs.existsSync(filePath)) continue;
    const raw = fs.readFileSync(filePath, 'utf8');
    const snap: OsmSnapshot = JSON.parse(raw);
    const { sites, stats } = analyzeSnapshot(snap);

    const roads: RoadSegmentView[] = snap.roads
      .filter((r) => r.type === 'way' && r.geometry && r.geometry.length >= 2)
      .map((r) => ({
        id: r.id,
        name: r.tags?.name || r.tags?.ref || r.tags?.highway || 'Road',
        roadClass: r.tags?.highway || 'unknown',
        speedKmh: Number(r.tags?.maxspeed) || 0,
        speedSource: r.tags?.maxspeed ? 'maxspeed_tag' : 'road_class_proxy',
        geometry: r.geometry!,
      }));

    const crossings: CrossingPointView[] = snap.crossings
      .map((c) => {
        const lat = c.lat ?? c.center?.lat;
        const lon = c.lon ?? c.center?.lon;
        if (typeof lat !== 'number' || typeof lon !== 'number') return null;
        return {
          id: `${c.type}/${c.id}`,
          lat,
          lon,
          kind: c.tags?.highway || c.tags?.crossing || 'crossing',
        };
      })
      .filter((x): x is CrossingPointView => x !== null);

    bundles.push({
      areaId: snap.area.id,
      areaName: snap.area.name,
      areaKind: snap.area.kind,
      bbox: snap.area.bbox,
      fetchedAt: snap.fetchedAt,
      notes: snap.area.notes,
      stats,
      sites,
      roads,
      crossings,
    });
  }

  return bundles;
}
