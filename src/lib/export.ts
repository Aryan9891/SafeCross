import type { ScreenedSite } from './types';

function csvCell(val: string | number | boolean | null | undefined): string {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildSurveyCsv(
  sites: ScreenedSite[],
  checkedIds: Set<string>
): string {
  const headers = [
    'rank',
    'priority',
    'status',
    'score_total',
    'area_id',
    'area_name',
    'area_kind',
    'site_id',
    'name',
    'generator_type',
    'road_name',
    'road_class',
    'speed_kmh',
    'speed_source',
    'distance_to_road_m',
    'nearest_crossing_m',
    'nearest_crossing_type',
    'data_confidence',
    'checked_on_ground',
    'lat',
    'lon',
    'osm_url',
    'map_url',
  ];

  const rows = sites.map((s, idx) => [
    idx + 1,
    s.priority,
    s.flagged ? 'candidate_gap' : 'crossing_mapped',
    s.score.total,
    s.areaId,
    s.areaName,
    s.areaKind,
    s.id,
    s.name,
    s.generatorType,
    s.roadName,
    s.roadClass,
    s.speedKmh,
    s.speedSource,
    s.distanceToRoadMeters,
    s.nearestCrossingMeters ?? '',
    s.nearestCrossingType ?? '',
    s.confidenceLabel,
    checkedIds.has(s.id) ? 'YES' : 'NO',
    s.lat,
    s.lon,
    s.osmUrl,
    s.mapUrl,
  ]);

  return [
    headers.map(csvCell).join(','),
    ...rows.map((r) => r.map(csvCell).join(',')),
  ].join('\n');
}

export function buildSurveyGeoJson(
  sites: ScreenedSite[],
  checkedIds: Set<string>
): string {
  const fc = {
    type: 'FeatureCollection',
    attribution: '© OpenStreetMap contributors (ODbL)',
    disclaimer:
      'SafeCross screens infrastructure crossing gaps; it does NOT predict crashes. Flagged = candidate gap to verify.',
    features: sites.map((s, idx) => ({
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: [s.lon, s.lat],
      },
      properties: {
        rank: idx + 1,
        id: s.id,
        name: s.name,
        generatorType: s.generatorType,
        areaId: s.areaId,
        areaName: s.areaName,
        areaKind: s.areaKind,
        roadName: s.roadName,
        roadClass: s.roadClass,
        speedKmh: s.speedKmh,
        speedSource: s.speedSource,
        distanceToRoadMeters: s.distanceToRoadMeters,
        nearestCrossingMeters: s.nearestCrossingMeters,
        flagged: s.flagged,
        statusLabel: s.flagged ? 'Candidate gap to verify' : 'Crossing mapped <=100m',
        priority: s.priority,
        score: s.score.total,
        dataConfidence: s.confidenceLabel,
        checkedOnGround: checkedIds.has(s.id),
        osmUrl: s.osmUrl,
      },
    })),
  };
  return JSON.stringify(fc, null, 2);
}

export function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
