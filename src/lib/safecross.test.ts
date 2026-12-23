import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeSnapshot,
  parseMaxspeedKmh,
  resolveRoadSpeed,
  snapPointToPolyline,
} from './safecross.ts';
import type { OsmSnapshot } from './types.ts';

test('parseMaxspeedKmh handles km/h, mph, and invalid values', () => {
  assert.equal(parseMaxspeedKmh('60'), 60);
  assert.equal(parseMaxspeedKmh('50 km/h'), 50);
  assert.equal(parseMaxspeedKmh('30 mph'), 48);
  assert.equal(parseMaxspeedKmh('none'), null);
  assert.equal(parseMaxspeedKmh(undefined), null);
});

test('resolveRoadSpeed labels maxspeed tag vs road_class_proxy', () => {
  const tagged = resolveRoadSpeed({ highway: 'residential', maxspeed: '40' });
  assert.equal(tagged.eligible, true);
  assert.equal(tagged.speedSource, 'maxspeed_tag');
  assert.equal(tagged.speedKmh, 40);

  const proxy = resolveRoadSpeed({ highway: 'primary' });
  assert.equal(proxy.eligible, true);
  assert.equal(proxy.speedSource, 'road_class_proxy');
  assert.equal(proxy.speedKmh, 60);

  const slow = resolveRoadSpeed({ highway: 'residential' });
  assert.equal(slow.eligible, false);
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
