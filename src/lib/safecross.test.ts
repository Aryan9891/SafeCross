import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeSnapshot,
  classifyCrossing,
  computeScore,
  deduplicateGenerators,
  isElevatedOrUnderground,
  parseMaxspeedKmh,
  resolveRoadSpeed,
  snapPointToPolyline,
} from './safecross.ts';
import { buildSurveyCsv, buildSurveyGeoJson } from './export.ts';
import type { OsmSnapshot } from './types.ts';

test('parseMaxspeedKmh handles km/h, mph, and invalid values', () => {
  assert.equal(parseMaxspeedKmh('60'), 60);
  assert.equal(parseMaxspeedKmh('50 km/h'), 50);
  assert.equal(parseMaxspeedKmh('30 mph'), 48);
  assert.equal(parseMaxspeedKmh('none'), null);
  assert.equal(parseMaxspeedKmh(undefined), null);
});

test('resolveRoadSpeed labels maxspeed tag vs road_class_proxy and enforces >=50 on minor roads', () => {
  const slowResidential = resolveRoadSpeed({ highway: 'residential', maxspeed: '40' });
  assert.equal(slowResidential.eligible, false);

  const slowTertiary = resolveRoadSpeed({ highway: 'tertiary', maxspeed: '45' });
  assert.equal(slowTertiary.eligible, false);

  const fastResidential = resolveRoadSpeed({ highway: 'residential', maxspeed: '50' });
  assert.equal(fastResidential.eligible, true);
  assert.equal(fastResidential.speedSource, 'maxspeed_tag');
  assert.equal(fastResidential.speedKmh, 50);

  const proxy = resolveRoadSpeed({ highway: 'primary' });
  assert.equal(proxy.eligible, true);
  assert.equal(proxy.speedSource, 'road_class_proxy');
  assert.equal(proxy.speedKmh, 60);

  const untaggedResidential = resolveRoadSpeed({ highway: 'residential' });
  assert.equal(untaggedResidential.eligible, false);
});

test('snapPointToPolyline computes perpendicular distance and along-road offset', () => {
  const line = [
    { lat: 28.6600, lon: 77.4000 },
    { lat: 28.6600, lon: 77.4020 },
  ];
  const mid = { lat: 28.66018, lon: 77.4010 };
  const snap = snapPointToPolyline(mid, line);
  assert.ok(snap !== null);
  assert.ok(snap.distanceMeters > 15 && snap.distanceMeters < 25, `got ${snap.distanceMeters}`);
  assert.ok(snap.alongMeters > 80 && snap.alongMeters < 115, `got ${snap.alongMeters}`);
});

function makeFixtureSnapshot(includeHospitalCrossing: boolean): OsmSnapshot {
  return {
    area: {
      id: 'fixture',
      name: 'Hand-made Fixture',
      kind: 'urban',
      bbox: [28.65, 77.39, 28.67, 77.42],
    },
    fetchedAt: '2026-12-23T00:00:00.000Z',
    attribution: '© OpenStreetMap contributors (ODbL)',
    roads: [
      {
        type: 'way',
        id: 1001,
        tags: { highway: 'primary', name: 'Test Arterial Road', maxspeed: '60' },
        geometry: [
          { lat: 28.6600, lon: 77.4000 },
          { lat: 28.6600, lon: 77.4050 },
        ],
      },
    ],
    generators: [
      {
        type: 'node',
        id: 2001,
        lat: 28.66018,
        lon: 77.4005,
        tags: { amenity: 'school', name: 'Fixture Public School' },
      },
      {
        type: 'node',
        id: 2002,
        lat: 28.66025,
        lon: 77.4040,
        tags: { amenity: 'hospital', name: 'Fixture Civil Hospital' },
      },
      {
        type: 'node',
        id: 2003,
        lat: 28.66080,
        lon: 77.4025,
        tags: { amenity: 'place_of_worship', name: 'Far Temple' },
      },
    ],
    crossings: includeHospitalCrossing
      ? [
          {
            type: 'node',
            id: 3001,
            lat: 28.6600,
            lon: 77.4045,
            tags: { highway: 'crossing' },
          },
        ]
      : [],
  };
}

test('hand-made fixture flags gap, skips covered crossing, and excludes >50m generator', () => {
  const { sites, stats } = analyzeSnapshot(makeFixtureSnapshot(true));
  assert.equal(stats.eligibleGeneratorsWithin50m, 2);
  assert.equal(stats.flaggedCount, 1);
  assert.equal(stats.unflaggedCount, 1);

  const school = sites.find((s) => s.osmId === 2001);
  const hospital = sites.find((s) => s.osmId === 2002);
  assert.ok(school && hospital);
  assert.equal(school.flagged, true);
  assert.equal(hospital.flagged, false);
  assert.ok(hospital.nearestCrossingMeters !== null && hospital.nearestCrossingMeters <= 100);
});

test('sanity logic test: removing known crossing causes engine to flag the hospital', () => {
  const before = analyzeSnapshot(makeFixtureSnapshot(true));
  const after = analyzeSnapshot(makeFixtureSnapshot(false));
  assert.equal(before.stats.flaggedCount, 1);
  assert.equal(after.stats.flaggedCount, 2);
  const hospitalAfter = after.sites.find((s) => s.osmId === 2002);
  assert.equal(hospitalAfter?.flagged, true);
});

test('100 m straight-line fallback covers crossing off the matched road way', () => {
  const snap = makeFixtureSnapshot(false);
  // Add a crossing ~65 m north of the school (which is 20 m north of the road, so crossing is 85 m from road > 30 m)
  snap.crossings.push({
    type: 'node',
    id: 3002,
    lat: 28.66076,
    lon: 77.4005,
    tags: { highway: 'crossing' },
  });
  const { sites } = analyzeSnapshot(snap);
  const school = sites.find((s) => s.osmId === 2001);
  assert.ok(school);
  assert.equal(school.flagged, false);
  assert.ok(
    school.nearestCrossingMeters !== null && school.nearestCrossingMeters <= 100,
    `expected <=100m via fallback, got ${school.nearestCrossingMeters}`
  );
});

test('classifyCrossing identifies crossings, signals, footbridges, underpasses, and non-crossings', () => {
  assert.equal(classifyCrossing({ highway: 'crossing' }), 'crossing');
  assert.equal(classifyCrossing({ highway: 'traffic_signals' }), 'traffic_signals');
  assert.equal(classifyCrossing({ highway: 'footway', footway: 'crossing' }), 'crossing');
  assert.equal(classifyCrossing({ highway: 'footway', bridge: 'yes' }), 'footbridge');
  assert.equal(classifyCrossing({ highway: 'pedestrian', tunnel: 'yes' }), 'underpass');
  assert.equal(classifyCrossing({ highway: 'residential' }), null);
});

test('computeScore enforces HIGH (>=75), MEDIUM (55-74), and LOW (<55 or covered) thresholds', () => {
  // trunk (40) + school (30) + noCrossing (20) + maxspeed_tag (5) + named (3) + lanes (2) = 100 -> HIGH
  const high = computeScore({
    roadClass: 'trunk',
    speedKmh: 80,
    speedSource: 'maxspeed_tag',
    generatorType: 'school',
    hasCrossingWithin100m: false,
    hasGeneratorName: true,
    hasLanesTag: true,
  });
  assert.equal(high.score.total, 100);
  assert.equal(high.priority, 'HIGH');

  // secondary at 40 km/h (24) + place_of_worship (16) + noCrossing (20) + 0 conf = 60 -> MEDIUM
  const med = computeScore({
    roadClass: 'secondary',
    speedKmh: 40,
    speedSource: 'road_class_proxy',
    generatorType: 'place_of_worship',
    hasCrossingWithin100m: false,
    hasGeneratorName: false,
    hasLanesTag: false,
  });
  assert.equal(med.score.total, 60);
  assert.equal(med.priority, 'MEDIUM');

  // covered crossing -> always LOW regardless of road/generator
  const covered = computeScore({
    roadClass: 'trunk',
    speedKmh: 80,
    speedSource: 'maxspeed_tag',
    generatorType: 'school',
    hasCrossingWithin100m: true,
    hasGeneratorName: true,
    hasLanesTag: true,
  });
  assert.equal(covered.priority, 'LOW');
});

test('buildSurveyCsv and buildSurveyGeoJson serialize sites and checked_on_ground state', () => {
  const { sites } = analyzeSnapshot(makeFixtureSnapshot(true));
  const checked = new Set<string>([sites[0].id]);

  const csv = buildSurveyCsv(sites, checked);
  const lines = csv.split('\n');
  assert.equal(lines.length, 3); // header + 2 sites
  assert.ok(lines[0].includes('checked_on_ground'));
  assert.ok(lines[1].includes(',YES,'));
  assert.ok(lines[2].includes(',NO,'));

  const gj = JSON.parse(buildSurveyGeoJson(sites, checked));
  assert.equal(gj.type, 'FeatureCollection');
  assert.equal(gj.features.length, 2);
  assert.equal(gj.features[0].properties.checkedOnGround, true);
  assert.equal(gj.features[1].properties.checkedOnGround, false);
});

test('isElevatedOrUnderground excludes bridge, tunnel, layer > 0, and flyover names', () => {
  assert.equal(isElevatedOrUnderground({ highway: 'trunk', bridge: 'yes' }), true);
  assert.equal(isElevatedOrUnderground({ highway: 'primary', tunnel: 'yes' }), true);
  assert.equal(isElevatedOrUnderground({ highway: 'primary', layer: '1' }), true);
  assert.equal(isElevatedOrUnderground({ highway: 'trunk', name: 'Mohan Nagar Flyover' }), true);
  assert.equal(isElevatedOrUnderground({ highway: 'primary', name: 'GT Road', layer: '0' }), false);
});

test('motorway and motorway_link are excluded even when maxspeed >= 50', () => {
  assert.equal(resolveRoadSpeed({ highway: 'motorway', maxspeed: '100' }).eligible, false);
  assert.equal(resolveRoadSpeed({ highway: 'motorway_link', maxspeed: '60' }).eligible, false);
});

test('elevated flyover is skipped in favor of nearest at-grade road (or site skipped if none)', () => {
  const snap = makeFixtureSnapshot(false);
  // Make the only road a flyover -> all sites should be skipped
  snap.roads[0].tags = { highway: 'trunk', name: 'Test Flyover', bridge: 'yes', layer: '1' };
  const skipped = analyzeSnapshot(snap);
  assert.equal(skipped.stats.totalFastRoads, 0);
  assert.equal(skipped.sites.length, 0);

  // Add an at-grade secondary road 40 m north of the school -> school matches the at-grade road
  snap.roads.push({
    type: 'way',
    id: 1002,
    tags: { highway: 'secondary', name: 'At-Grade Service Arterial' },
    geometry: [
      { lat: 28.6604, lon: 77.4000 },
      { lat: 28.6604, lon: 77.4050 },
    ],
  });
  const matched = analyzeSnapshot(snap);
  assert.equal(matched.stats.totalFastRoads, 1);
  const school = matched.sites.find((s) => s.osmId === 2001);
  assert.equal(school?.roadId, 1002);
  assert.equal(school?.roadName, 'At-Grade Service Arterial');
});

test('deduplicateGenerators merges same-type generators within 30 m and keeps the named one', () => {
  const elements: OsmSnapshot['generators'] = [
    {
      type: 'node',
      id: 1,
      lat: 28.6600,
      lon: 77.4000,
      tags: { highway: 'bus_stop' }, // unnamed
    },
    {
      type: 'node',
      id: 2,
      lat: 28.6601, // ~11 m away
      lon: 77.4000,
      tags: { highway: 'bus_stop', name: 'Sector 10 Bus Stop' }, // named
    },
    {
      type: 'node',
      id: 3,
      lat: 28.66005, // ~5.5 m away, different type -> should NOT merge
      lon: 77.4000,
      tags: { amenity: 'school', name: 'Sector 10 School' },
    },
  ];
  const kept = deduplicateGenerators(elements);
  assert.equal(kept.length, 2);
  const busStop = kept.find((k) => k.generatorType === 'bus_stop');
  assert.equal(busStop?.el.id, 2);
  assert.equal(busStop?.el.tags?.name, 'Sector 10 Bus Stop');
});
