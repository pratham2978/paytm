process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-jwt-secret-paytm-saathi-claims-123456';
process.env.INTERNAL_API_KEY = 'test-internal-api-key-123456';
process.env.AI_STUB_MODE = 'true';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

const { createApp } = require('../src/app');
const {
  ATTACK_SCENARIOS,
  sha256Hex,
  buildSampleHashChain,
  validateSampleFile,
  runAttackSimulation,
} = require('../src/services/securityLabEngine');

describe('Cybersecurity Centre API & Lab Engine', () => {
  it('rejects unauthenticated requests to /api/v1/security-centre/overview with 401', async () => {
    const app = createApp();
    const res = await request(app).get('/api/v1/security-centre/overview');
    assert.equal(res.status, 401);
  });

  it('runs all 9 attack simulations safely and marks them blocked', () => {
    const expectedKeys = [
      'SQL_INJECTION',
      'STORED_XSS',
      'REFLECTED_XSS',
      'DOM_XSS',
      'CSRF',
      'IDOR',
      'DOS',
      'DDOS',
      'PROMPT_INJECTION',
    ];

    for (const key of expectedKeys) {
      assert.ok(ATTACK_SCENARIOS[key], `Missing scenario ${key}`);
      const sim = runAttackSimulation(key);
      assert.equal(sim.scenario, key);
      assert.equal(sim.blocked, true);
      assert.ok(sim.name);
      assert.ok(sim.mechanism);
      assert.ok(sim.systemResponse);
    }
  });

  it('computes 64-char SHA-256 hex digests and demonstrates the avalanche effect', () => {
    const h1 = sha256Hex('SAATHI-5000');
    const h2 = sha256Hex('SAATHI-5001');
    assert.match(h1, /^[a-f0-9]{64}$/);
    assert.match(h2, /^[a-f0-9]{64}$/);
    assert.notEqual(h1, h2);
  });

  it('validates intact hash chain and detects tampering at record #2', () => {
    const clean = buildSampleHashChain(null);
    assert.equal(clean.valid, true);
    assert.equal(clean.brokenAt, null);
    assert.equal(clean.chain.length, 3);

    const tampered = buildSampleHashChain(1);
    assert.equal(tampered.valid, false);
    assert.equal(tampered.brokenAt, 2);
  });

  it('rejects .exe / unsupported MIME files and allows valid image/png under 10 MB', () => {
    const badExt = validateSampleFile({
      filename: 'payload.exe',
      mimeType: 'application/x-msdownload',
      sizeBytes: 2048,
    });
    assert.equal(badExt.allowed, false);
    assert.ok(badExt.reasons.length >= 1);

    const okPng = validateSampleFile({
      filename: 'payout.png',
      mimeType: 'image/png',
      sizeBytes: 512000,
    });
    assert.equal(okPng.allowed, true);
    assert.equal(okPng.reasons.length, 0);
  });
});
