export type AreaKind = 'urban' | 'rural';

export interface AreaMeta {
  id: string;
  name: string;
  kind: AreaKind;
  bbox: [number, number, number, number];
  notes?: string;
}

export interface OsmLatLon {
  lat: number;
  lon: number;
}

export interface OsmElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: OsmLatLon;
  geometry?: OsmLatLon[];
  tags?: Record<string, string>;
}

export interface OsmSnapshot {
  area: AreaMeta;
  fetchedAt: string;
  attribution: string;
  roads: OsmElement[];
  generators: OsmElement[];
  crossings: OsmElement[];
}

export type GeneratorKind =
  | 'school'
  | 'hospital'
  | 'clinic'
  | 'bus_stop'
  | 'marketplace'
  | 'college'
  | 'university'
  | 'place_of_worship';

export type SpeedSource = 'maxspeed_tag' | 'road_class_proxy';

export type PriorityLevel = 'HIGH' | 'MEDIUM' | 'LOW';

export interface ScoreBreakdown {
  roadSpeedScore: number;
  generatorTypeScore: number;
  noCrossingScore: number;
  dataConfidenceScore: number;
  total: number;
}

export interface ScreenedSite {
  id: string;
  osmType: 'node' | 'way' | 'relation';
  osmId: number;
  areaId: string;
  areaName: string;
  areaKind: AreaKind;
  name: string;
  generatorType: GeneratorKind;
  lat: number;
  lon: number;
  roadId: number;
  roadName: string;
  roadClass: string;
  speedKmh: number;
  speedSource: SpeedSource;
  hasFootwayTag: boolean;
  distanceToRoadMeters: number;
  nearestCrossingMeters: number | null;
  nearestCrossingType: string | null;
  flagged: boolean;
  priority: PriorityLevel;
  confidenceLabel: 'HIGH' | 'MEDIUM' | 'LOW';
  score: ScoreBreakdown;
  osmUrl: string;
  mapUrl: string;
}

export interface AreaStats {
  areaId: string;
  areaName: string;
  areaKind: AreaKind;
  totalFastRoads: number;
  roadsMissingMaxspeed: number;
  missingMaxspeedPct: number;
  roadsMissingSidewalk: number;
  missingSidewalkPct: number;
  totalGeneratorsInBox: number;
  eligibleGeneratorsWithin50m: number;
  flaggedCount: number;
  unflaggedCount: number;
  totalCrossingsInBox: number;
}
