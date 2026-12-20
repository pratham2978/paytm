const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  createDowntimeCasePayload,
  calculateDistanceKm,
  rankPartners,
  updateRecoveryStatus,
} = require('../src/services/continuityEngine');

describe('Saathi Kamai Phase 3 — Earning Continuity Engine', () => {
  it('validates downtime case inputs and location bounds', () => {
    const ok = createDowntimeCasePayload({
      riderId: 'rider-1',
      vehicleType: 'ELECTRIC_SCOOTER',
      issueType: 'BREAKDOWN',
      description: 'Battery drained',
      latitude: 19.2403,
      longitude: 73.1305,
      needsTemporaryVehicle: true,
    });
    assert.equal(ok.status, 'REPORTED');
    assert.throws(() =>
      createDowntimeCasePayload({
        riderId: 'rider-1',
        vehicleType: 'ELECTRIC_SCOOTER',
        issueType: 'INVALID',
        description: 'Bad',
        latitude: 19.24,
        longitude: 73.13,
      })
    );
  });

  it('computes Haversine distance accurately', () => {
    const d = calculateDistanceKm(
      { latitude: 19.2403, longitude: 73.1305 },
      { latitude: 19.2445, longitude: 73.1360 }
    );
    assert.ok(d > 0.5 && d < 1.5);
  });

  it('ranks available affordable nearby partners higher than unavailable ones', () => {
    const ranked = rankPartners([
      { id: 'A', price_per_day: 180, distanceKm: 3, available_units: 0 },
      { id: 'B', price_per_day: 250, distanceKm: 2, available_units: 3 },
    ]);
    assert.equal(ranked[0].id, 'B');
  });

  it('enforces sequential recovery stage transitions', () => {
    const next = updateRecoveryStatus('REPORTED', 'PARTNER_SELECTED');
    assert.equal(next.status, 'PARTNER_SELECTED');
    assert.throws(() => updateRecoveryStatus('REPORTED', 'BACK_TO_EARNING'));
  });
});
