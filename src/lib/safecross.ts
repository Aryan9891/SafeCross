import type {
  AreaStats,
  GeneratorKind,
  OsmElement,
  OsmLatLon,
  OsmSnapshot,
  PriorityLevel,
  ScoreBreakdown,
  ScreenedSite,
  SpeedSource,
} from './types.ts';

export const MAX_GENERATOR_ROAD_DIST_M = 50;
export const CROSSING_SEARCH_RADIUS_M = 100;
export const CROSSING_TO_ROAD_MAX_DIST_M = 30;

export const SCORING_WEIGHTS = {
  roadSpeedMax: 40,
  generatorTypeMax: 30,
  noCrossing: 20,
  dataConfidenceMax: 10,
} as const;

export const ROAD_CLASS_PROXY_SPEED_KMH: Record<string, number> = {
  trunk: 80,
  trunk_link: 60,
  primary: 60,
  primary_link: 50,
  secondary: 50,
  secondary_link: 40,
};

const FAST_ROAD_CLASSES = new Set(Object.keys(ROAD_CLASS_PROXY_SPEED_KMH));

const GENERATOR_SCORES: Record<GeneratorKind, number> = {
  school: 30,
  hospital: 26,
  clinic: 24,
  bus_stop: 22,
  marketplace: 22,
  college: 18,
  university: 18,
  place_of_worship: 16,
};

const EARTH_R_M = 6371000;

export function haversineMeters(a: OsmLatLon, b: OsmLatLon): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_R_M * Math.asin(Math.min(1, Math.sqrt(s)));
}

function toLocalXY(p: OsmLatLon, origin: OsmLatLon): { x: number; y: number } {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const cosLat = Math.cos(toRad(origin.lat));
  return {
    x: toRad(p.lon - origin.lon) * EARTH_R_M * cosLat,
    y: toRad(p.lat - origin.lat) * EARTH_R_M,
  };
}

export interface PolylineSnapResult {
  distanceMeters: number;
  alongMeters: number;
  totalLengthMeters: number;
}

export function snapPointToPolyline(
  point: OsmLatLon,
  polyline: OsmLatLon[]
): PolylineSnapResult | null {
  if (polyline.length < 2) return null;
  const p = toLocalXY(point, point);
  let bestDistSq = Infinity;
  let bestAlong = 0;
  let cumLen = 0;

  for (let i = 0; i < polyline.length - 1; i++) {
    const a = toLocalXY(polyline[i], point);
    const b = toLocalXY(polyline[i + 1], point);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const segLenSq = dx * dx + dy * dy;
    const segLen = Math.sqrt(segLenSq);

    let t = 0;
    if (segLenSq > 1e-9) {
      t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / segLenSq;
      t = Math.max(0, Math.min(1, t));
    }

    const projX = a.x + t * dx;
    const projY = a.y + t * dy;
    const distSq = (p.x - projX) ** 2 + (p.y - projY) ** 2;

    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      bestAlong = cumLen + t * segLen;
    }
    cumLen += segLen;
  }

  return {
    distanceMeters: Math.sqrt(bestDistSq),
    alongMeters: bestAlong,
    totalLengthMeters: cumLen,
  };
}

export function parseMaxspeedKmh(raw?: string): number | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  const match = trimmed.match(/^(\d+(?:\.\d+)?)/);
  if (!match) return null;
  const val = Number(match[1]);
  if (!Number.isFinite(val) || val <= 0) return null;
  if (trimmed.includes('mph')) return Math.round(val * 1.60934);
  return Math.round(val);
}

export function isElevatedOrUnderground(tags: Record<string, string> = {}): boolean {
  if (tags.bridge && tags.bridge.toLowerCase() !== 'no') return true;
  if (tags.tunnel && tags.tunnel.toLowerCase() !== 'no') return true;
  if (tags.layer !== undefined) {
    const layer = Number(tags.layer);
    if (Number.isFinite(layer) && layer > 0) return true;
  }
  if (tags.name && /\bflyover\b/i.test(tags.name)) return true;
  return false;
}

export function resolveRoadSpeed(tags: Record<string, string> = {}): {
  eligible: boolean;
  speedKmh: number;
  speedSource: SpeedSource;
  roadClass: string;
} {
  const roadClass = tags.highway ?? 'unknown';
  if (roadClass === 'motorway' || roadClass === 'motorway_link' || isElevatedOrUnderground(tags)) {
    return {
      eligible: false,
      speedKmh: 0,
      speedSource: 'road_class_proxy',
      roadClass,
    };
  }
  const parsedSpeed = parseMaxspeedKmh(tags.maxspeed);
  if (parsedSpeed !== null) {
    return {
      eligible: FAST_ROAD_CLASSES.has(roadClass) || parsedSpeed >= 50,
      speedKmh: parsedSpeed,
      speedSource: 'maxspeed_tag',
      roadClass,
    };
  }
  const proxy = ROAD_CLASS_PROXY_SPEED_KMH[roadClass];
  if (proxy !== undefined) {
    return {
      eligible: true,
      speedKmh: proxy,
      speedSource: 'road_class_proxy',
      roadClass,
    };
  }
  return {
    eligible: false,
    speedKmh: 30,
    speedSource: 'road_class_proxy',
    roadClass,
  };
}

export function classifyGenerator(tags: Record<string, string> = {}): GeneratorKind | null {
  if (tags.highway === 'bus_stop' || tags.public_transport === 'platform') {
    return 'bus_stop';
  }
  const amenity = tags.amenity;
  if (
    amenity === 'school' ||
    amenity === 'hospital' ||
    amenity === 'clinic' ||
    amenity === 'marketplace' ||
    amenity === 'college' ||
    amenity === 'university' ||
    amenity === 'place_of_worship'
  ) {
    return amenity;
  }
  return null;
}

export function classifyCrossing(tags: Record<string, string> = {}): string | null {
  if (tags.highway === 'crossing' || tags.crossing) return 'crossing';
  if (tags.highway === 'traffic_signals') return 'traffic_signals';
  if (tags.footway === 'crossing') return 'crossing';
  if (tags.bridge && ['footway', 'pedestrian', 'steps'].includes(tags.highway ?? '')) {
    return 'footbridge';
  }
  if (tags.tunnel && ['footway', 'pedestrian', 'steps'].includes(tags.highway ?? '')) {
    return 'underpass';
  }
  return null;
}

export function getElementCenter(el: OsmElement): OsmLatLon | null {
  if (typeof el.lat === 'number' && typeof el.lon === 'number') {
    return { lat: el.lat, lon: el.lon };
  }
  if (el.center) return el.center;
  if (el.geometry && el.geometry.length > 0) {
    const mid = el.geometry[Math.floor(el.geometry.length / 2)];
    return { lat: mid.lat, lon: mid.lon };
  }
  return null;
}

export function hasFootwayOrSidewalk(tags: Record<string, string> = {}): boolean {
  const sw = tags.sidewalk;
  if (sw && !['no', 'none'].includes(sw.toLowerCase())) return true;
  if (tags.footway && tags.footway !== 'no') return true;
  if (tags.foot && ['yes', 'designated'].includes(tags.foot.toLowerCase())) return true;
  return false;
}

export function computeScore(params: {
  roadClass: string;
  speedKmh: number;
  speedSource: SpeedSource;
  generatorType: GeneratorKind;
  hasCrossingWithin100m: boolean;
  hasGeneratorName: boolean;
  hasLanesTag: boolean;
}): { score: ScoreBreakdown; priority: PriorityLevel; confidenceLabel: 'HIGH' | 'MEDIUM' | 'LOW' } {
  let roadSpeedScore = 24;
  if (params.roadClass.startsWith('trunk') || params.speedKmh >= 70) {
    roadSpeedScore = 40;
  } else if (params.roadClass.startsWith('primary') || params.speedKmh >= 50) {
    roadSpeedScore = 32;
  }

  const generatorTypeScore = GENERATOR_SCORES[params.generatorType] ?? 18;
  const noCrossingScore = params.hasCrossingWithin100m ? 0 : SCORING_WEIGHTS.noCrossing;

  let dataConfidenceScore = 0;
  if (params.speedSource === 'maxspeed_tag') dataConfidenceScore += 5;
  if (params.hasGeneratorName) dataConfidenceScore += 3;
  if (params.hasLanesTag) dataConfidenceScore += 2;

  const total =
    roadSpeedScore +
    generatorTypeScore +
    noCrossingScore +
    dataConfidenceScore;

  let priority: PriorityLevel = 'LOW';
  if (!params.hasCrossingWithin100m) {
    if (total >= 75) priority = 'HIGH';
    else if (total >= 55) priority = 'MEDIUM';
  }

  const confidenceLabel =
    dataConfidenceScore >= 7 ? 'HIGH' : dataConfidenceScore >= 3 ? 'MEDIUM' : 'LOW';

  return {
    score: {
      roadSpeedScore,
      generatorTypeScore,
      noCrossingScore,
      dataConfidenceScore,
      total,
    },
    priority,
    confidenceLabel,
  };
}

export const DUPLICATE_GENERATOR_MERGE_M = 30;

export function deduplicateGenerators(
  elements: OsmElement[]
): Array<{ el: OsmElement; center: OsmLatLon; generatorType: GeneratorKind }> {
  const parsed: Array<{ el: OsmElement; center: OsmLatLon; generatorType: GeneratorKind }> = [];
  const seenIds = new Set<string>();

  for (const g of elements) {
    const uid = `${g.type}/${g.id}`;
    if (seenIds.has(uid)) continue;
    seenIds.add(uid);

    const center = getElementCenter(g);
    const generatorType = classifyGenerator(g.tags);
    if (!center || !generatorType) continue;
    parsed.push({ el: g, center, generatorType });
  }

  // Prefer named generators first so merging within 30 m keeps the named one
  parsed.sort((a, b) => {
    const aNamed = a.el.tags?.name ? 1 : 0;
    const bNamed = b.el.tags?.name ? 1 : 0;
    return bNamed - aNamed;
  });

  const kept: typeof parsed = [];
  for (const item of parsed) {
    const isDup = kept.some(
      (k) =>
        k.generatorType === item.generatorType &&
        haversineMeters(k.center, item.center) <= DUPLICATE_GENERATOR_MERGE_M
    );
    if (!isDup) kept.push(item);
  }
  return kept;
}

export function analyzeSnapshot(snapshot: OsmSnapshot): {
  sites: ScreenedSite[];
  stats: AreaStats;
} {
  const fastRoads: Array<{
    el: OsmElement;
    geometry: OsmLatLon[];
    roadClass: string;
    speedKmh: number;
    speedSource: SpeedSource;
    hasFootwayTag: boolean;
  }> = [];

  let roadsMissingMaxspeed = 0;
  let roadsMissingSidewalk = 0;

  for (const r of snapshot.roads) {
    if (r.type !== 'way' || !r.geometry || r.geometry.length < 2) continue;
    const resolved = resolveRoadSpeed(r.tags);
    if (!resolved.eligible) continue;

    if (resolved.speedSource === 'road_class_proxy') roadsMissingMaxspeed++;
    const hasFootwayTag = hasFootwayOrSidewalk(r.tags);
    if (!r.tags?.sidewalk && !r.tags?.footway) roadsMissingSidewalk++;

    fastRoads.push({
      el: r,
      geometry: r.geometry,
      roadClass: resolved.roadClass,
      speedKmh: resolved.speedKmh,
      speedSource: resolved.speedSource,
      hasFootwayTag,
    });
  }

  const parsedCrossings: Array<{ center: OsmLatLon; kind: string }> = [];
  for (const c of snapshot.crossings) {
    const center = getElementCenter(c);
    const kind = classifyCrossing(c.tags);
    if (center && kind) parsedCrossings.push({ center, kind });
  }

  const dedupedGenerators = deduplicateGenerators(snapshot.generators);
  const sites: ScreenedSite[] = [];

  for (const { el: g, center, generatorType } of dedupedGenerators) {
    const uid = `${g.type}/${g.id}`;

    let bestRoad: (typeof fastRoads)[number] | null = null;
    let bestSnap: PolylineSnapResult | null = null;

    for (const road of fastRoads) {
      const snap = snapPointToPolyline(center, road.geometry);
      if (!snap) continue;
      if (!bestSnap || snap.distanceMeters < bestSnap.distanceMeters) {
        bestSnap = snap;
        bestRoad = road;
      }
    }

    if (!bestRoad || !bestSnap || bestSnap.distanceMeters > MAX_GENERATOR_ROAD_DIST_M) {
      continue;
    }

    let nearestCrossingMeters: number | null = null;
    let nearestCrossingType: string | null = null;

    for (const cr of parsedCrossings) {
      const crSnap = snapPointToPolyline(cr.center, bestRoad.geometry);
      if (!crSnap || crSnap.distanceMeters > CROSSING_TO_ROAD_MAX_DIST_M) continue;

      const alongDist = Math.abs(crSnap.alongMeters - bestSnap.alongMeters);
      if (nearestCrossingMeters === null || alongDist < nearestCrossingMeters) {
        nearestCrossingMeters = Math.round(alongDist);
        nearestCrossingType = cr.kind;
      }
    }

    if (nearestCrossingMeters === null || nearestCrossingMeters > CROSSING_SEARCH_RADIUS_M) {
      for (const cr of parsedCrossings) {
        const directDist = Math.round(haversineMeters(center, cr.center));
        if (nearestCrossingMeters === null || directDist < nearestCrossingMeters) {
          nearestCrossingMeters = directDist;
          nearestCrossingType = cr.kind;
        }
      }
    }

    const hasCrossingWithin100m =
      nearestCrossingMeters !== null && nearestCrossingMeters <= CROSSING_SEARCH_RADIUS_M;
    const flagged = !hasCrossingWithin100m;

    const { score, priority, confidenceLabel } = computeScore({
      roadClass: bestRoad.roadClass,
      speedKmh: bestRoad.speedKmh,
      speedSource: bestRoad.speedSource,
      generatorType,
      hasCrossingWithin100m,
      hasGeneratorName: Boolean(g.tags?.name),
      hasLanesTag: Boolean(bestRoad.el.tags?.lanes),
    });

    sites.push({
      id: uid,
      osmType: g.type,
      osmId: g.id,
      areaId: snapshot.area.id,
      areaName: snapshot.area.name,
      areaKind: snapshot.area.kind,
      name: g.tags?.name || `Unnamed ${generatorType.replace('_', ' ')}`,
      generatorType,
      lat: Number(center.lat.toFixed(6)),
      lon: Number(center.lon.toFixed(6)),
      roadId: bestRoad.el.id,
      roadName: bestRoad.el.tags?.name || bestRoad.el.tags?.ref || `Unnamed ${bestRoad.roadClass}`,
      roadClass: bestRoad.roadClass,
      speedKmh: bestRoad.speedKmh,
      speedSource: bestRoad.speedSource,
      hasFootwayTag: bestRoad.hasFootwayTag,
      distanceToRoadMeters: Math.round(bestSnap.distanceMeters),
      nearestCrossingMeters,
      nearestCrossingType,
      flagged,
      priority,
      confidenceLabel,
      score,
      osmUrl: `https://www.openstreetmap.org/${g.type}/${g.id}`,
      mapUrl: `https://www.openstreetmap.org/?mlat=${center.lat.toFixed(6)}&mlon=${center.lon.toFixed(6)}#map=18/${center.lat.toFixed(6)}/${center.lon.toFixed(6)}`,
    });
  }

  sites.sort((a, b) => {
    if (a.flagged !== b.flagged) return a.flagged ? -1 : 1;
    return b.score.total - a.score.total;
  });

  const flaggedCount = sites.filter((s) => s.flagged).length;
  const totalFastRoads = fastRoads.length;

  const stats: AreaStats = {
    areaId: snapshot.area.id,
    areaName: snapshot.area.name,
    areaKind: snapshot.area.kind,
    totalFastRoads,
    roadsMissingMaxspeed,
    missingMaxspeedPct: totalFastRoads ? Math.round((roadsMissingMaxspeed / totalFastRoads) * 100) : 0,
    roadsMissingSidewalk,
    missingSidewalkPct: totalFastRoads ? Math.round((roadsMissingSidewalk / totalFastRoads) * 100) : 0,
    totalGeneratorsInBox: snapshot.generators.length,
    eligibleGeneratorsWithin50m: sites.length,
    flaggedCount,
    unflaggedCount: sites.length - flaggedCount,
    totalCrossingsInBox: parsedCrossings.length,
  };

  return { sites, stats };
}

