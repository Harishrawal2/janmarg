const test = require('node:test');
const assert = require('node:assert/strict');
const {
  haversineMeters,
  matchNearestWard,
  findDuplicateCluster,
  computePriorityScore
} = require('../server/spatial');

test('haversineMeters computes accurate distance between two Kanpur coordinates', () => {
  const dist = haversineMeters(26.4812, 80.3145, 26.4820, 80.3152);
  assert.ok(dist > 80 && dist < 140, `Expected ~113m, got ${dist}`);
});

test('matchNearestWard routes coordinates to the closest municipal ward', () => {
  const { ward } = matchNearestWard(26.8470, 80.9465, 'Lucknow');
  assert.equal(ward.id, 'LKO-W01');
  assert.equal(ward.name, 'Hazratganj');
});

test('findDuplicateCluster merges open reports within 250m and same category', () => {
  const existing = [
    { id: 'JM-1', status: 'OPEN', category: 'water_main_break', lat: 26.8473, lng: 80.9469 }
  ];
  const match = findDuplicateCluster(existing, {
    lat: 26.8478,
    lng: 80.9472,
    category: 'water_main_break',
    radiusMeters: 250
  });
  assert.ok(match);
  assert.equal(match.parentTicket.id, 'JM-1');
});

test('computePriorityScore caps at 100 and reflects cluster boost', () => {
  const ward = { zoneMultiplier: 1.2 };
  const single = computePriorityScore({ category: 'road_pothole', ward, reportCount: 1 });
  const clustered = computePriorityScore({ category: 'road_pothole', ward, reportCount: 4 });
  const capped = computePriorityScore({ category: 'electrical_hazard', ward: { zoneMultiplier: 1.4 }, reportCount: 5 });
  assert.ok(clustered > single);
  assert.equal(capped, 100);
});
