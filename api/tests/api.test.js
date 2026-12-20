process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-jwt-secret-paytm-saathi-claims-123456';
process.env.INTERNAL_API_KEY = 'test-internal-api-key-123456';
process.env.AI_STUB_MODE = 'true';

const { describe, it, before, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const request = require('supertest');

const db = require('../src/config/db');
const aiClient = require('../src/services/aiClient');
const { createApp } = require('../src/app');

const IDS = {
  customerA: '11111111-1111-4111-8111-111111111111',
  customerB: '22222222-2222-4222-8222-222222222222',
  agentA: '33333333-3333-4333-8333-333333333333',
  admin: '44444444-4444-4444-8444-444444444444',
  claimA: '55555555-5555-4555-8555-555555555555',
  claimB: '66666666-6666-4666-8666-666666666666',
  docB: '77777777-7777-4777-8777-777777777777',
  sessionA: '88888888-8888-4888-8888-888888888888',
};

let passwordHash;
let app;
let customerAToken;
let agentAToken;
let adminToken;
let auditEntries = [];

const originalQuery = db.query;
const originalWithTransaction = db.withTransaction;

function installMockDb() {
  db.query = async (text, params = []) => {
    const sql = String(text).replace(/\s+/g, ' ').trim();

    if (sql.includes('FROM public.app_users') && sql.includes('lower(email)')) {
      const email = params[0];
      const users = {
        'customer@saathi.demo': {
          id: IDS.customerA,
          email: 'customer@saathi.demo',
          full_name: 'Aarav Sharma',
          phone: '+919000000001',
          password_hash: passwordHash,
          role: 'customer',
          preferred_language: 'hi',
          is_active: true,
        },
        'agent@saathi.demo': {
          id: IDS.agentA,
          email: 'agent@saathi.demo',
          full_name: 'Priya Verma',
          phone: '+919000000002',
          password_hash: passwordHash,
          role: 'agent',
          preferred_language: 'en',
          is_active: true,
        },
        'admin@saathi.demo': {
          id: IDS.admin,
          email: 'admin@saathi.demo',
          full_name: 'Admin User',
          phone: '+919000000003',
          password_hash: passwordHash,
          role: 'admin',
          preferred_language: 'en',
          is_active: true,
        },
      };
      return { rows: users[email] ? [users[email]] : [], rowCount: users[email] ? 1 : 0 };
    }

    if (sql.includes('FROM public.app_users') && sql.includes('WHERE id = $1')) {
      const id = params[0];
      if (id === IDS.customerA) {
        return {
          rows: [{ id: IDS.customerA, email: 'customer@saathi.demo', full_name: 'Aarav Sharma', role: 'customer', is_active: true }],
          rowCount: 1,
        };
      }
      return { rows: [], rowCount: 0 };
    }

    if (sql.includes('FROM public.claims WHERE id = $1')) {
      const id = params[0];
      if (id === IDS.claimA) {
        return {
          rows: [
            {
              id: IDS.claimA,
              claim_number: 'SAATHI-DEMO-001',
              customer_id: IDS.customerA,
              assigned_agent_id: IDS.agentA,
              policy_number: 'MOTOR-COMP-2026',
              vehicle_number: 'MH12AB1234',
              status: 'SUBMITTED',
            },
          ],
          rowCount: 1,
        };
      }
      if (id === IDS.claimB) {
        return {
          rows: [
            {
              id: IDS.claimB,
              claim_number: 'SAATHI-OTHER-002',
              customer_id: IDS.customerB,
              assigned_agent_id: null,
              policy_number: 'MOTOR-COMP-2026',
              vehicle_number: 'DL01XY9999',
              status: 'SUBMITTED',
            },
          ],
          rowCount: 1,
        };
      }
      return { rows: [], rowCount: 0 };
    }

    if (sql.includes('FROM public.claim_documents WHERE claim_id = $1 AND sha256_checksum = $2')) {
      return { rows: params[1] ? [{ id: 'existing-dup-id' }] : [], rowCount: 1 };
    }

    if (sql.includes('FROM public.claim_documents d JOIN public.claims c')) {
      if (params[0] === IDS.docB) {
        return {
          rows: [
            {
              id: IDS.docB,
              claim_id: IDS.claimB,
              storage_bucket: 'claim-files',
              storage_path: 'claims/other/secret.pdf',
              customer_id: IDS.customerB,
              assigned_agent_id: null,
            },
          ],
          rowCount: 1,
        };
      }
      return { rows: [], rowCount: 0 };
    }

    if (sql.includes('public.append_audit_log')) {
      const entry = {
        id: '99999999-9999-4999-8999-999999999999',
        sequence_no: auditEntries.length + 1,
        action: params[0],
        entity_type: params[1],
        entity_id: params[2],
        claim_id: params[3],
        payload: JSON.parse(params[4] || '{}'),
        actor_id: params[5],
        actor_role: params[6],
        prev_hash: '0'.repeat(64),
        record_hash: 'a'.repeat(64),
      };
      auditEntries.push(entry);
      return { rows: [entry], rowCount: 1 };
    }

    if (sql.includes('INSERT INTO public.claims')) {
      return {
        rows: [
          {
            id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            claim_number: params[0],
            customer_id: params[1],
            policy_number: params[2],
            vehicle_number: params[3],
            status: 'SUBMITTED',
            priority: params[10],
          },
        ],
        rowCount: 1,
      };
    }

    if (sql.includes('INSERT INTO public.document_checks')) {
      return {
        rows: [
          {
            id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
            document_id: params[0],
            check_type: params[1],
            status: params[2],
            confidence: params[3],
          },
        ],
        rowCount: 1,
      };
    }

    if (sql.includes('FROM public.chat_sessions s LEFT JOIN public.claims c')) {
      if (params[0] === IDS.sessionA) {
        return {
          rows: [
            {
              id: IDS.sessionA,
              claim_id: IDS.claimA,
              customer_id: IDS.customerA,
              channel: 'web',
              language: 'hi',
              claim_number: 'SAATHI-DEMO-001',
              claim_status: 'SUBMITTED',
              vehicle_number: 'MH12AB1234',
              policy_number: 'MOTOR-COMP-2026',
              claim_agent_id: IDS.agentA,
              claim_customer_id: IDS.customerA,
            },
          ],
          rowCount: 1,
        };
      }
      return { rows: [], rowCount: 0 };
    }

    if (sql.includes('INSERT INTO public.chat_messages')) {
      return {
        rows: [
          {
            id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
            session_id: params[0],
            sender: sql.includes("'assistant'") ? 'assistant' : params[1],
            message_text: sql.includes("'assistant'") ? params[1] : params[3],
            language: sql.includes("'assistant'") ? params[2] : params[4],
          },
        ],
        rowCount: 1,
      };
    }

    if (sql.includes('FROM public.chat_messages')) {
      return { rows: [], rowCount: 0 };
    }

    if (sql.includes('INSERT INTO public.ai_runs')) {
      return { rows: [], rowCount: 1 };
    }

    return { rows: [], rowCount: 0 };
  };

  db.withTransaction = async (fn) => fn({ query: db.query });
}

describe('Paytm Saathi Phase 2 API', () => {
  before(async () => {
    passwordHash = await bcrypt.hash('SaathiDemo@2026', 10);
    installMockDb();
    app = createApp();

    const custLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'customer@saathi.demo', password: 'SaathiDemo@2026' });
    customerAToken = custLogin.body.data.token;

    const agentLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'agent@saathi.demo', password: 'SaathiDemo@2026' });
    agentAToken = agentLogin.body.data.token;

    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@saathi.demo', password: 'SaathiDemo@2026' });
    adminToken = adminLogin.body.data.token;
  });

  afterEach(() => {
    auditEntries = [];
  });

  it('GET /api/v1/health returns 200 with expected payload', async () => {
    const res = await request(app).get('/api/v1/health');
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, {
      success: true,
      data: {
        status: 'ok',
        service: 'paytm-saathi-api',
        version: '1.0.0',
      },
    });
  });

  it('POST /api/v1/auth/login succeeds with valid credentials (200)', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'customer@saathi.demo', password: 'SaathiDemo@2026' });
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(res.body.data.token);
    assert.equal(res.body.data.user.role, 'CUSTOMER');
  });

  it('POST /api/v1/auth/login fails with invalid password (401)', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'customer@saathi.demo', password: 'WrongPassword!' });
    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
  });

  it('Protected route without JWT returns 401', async () => {
    const res = await request(app).get('/api/v1/claims');
    assert.equal(res.status, 401);
  });

  it('Customer accessing another customer claim returns 403', async () => {
    const res = await request(app)
      .get(`/api/v1/claims/${IDS.claimB}`)
      .set('Authorization', `Bearer ${customerAToken}`);
    assert.equal(res.status, 403);
  });

  it('Customer attempting agent review returns 403', async () => {
    const res = await request(app)
      .post(`/api/v1/ops/claims/${IDS.claimA}/review`)
      .set('Authorization', `Bearer ${customerAToken}`)
      .send({ decision: 'APPROVE', rationale: 'Trying to self-approve' });
    assert.equal(res.status, 403);
  });

  it('Valid claim creation returns 201', async () => {
    const res = await request(app)
      .post('/api/v1/claims')
      .set('Authorization', `Bearer ${customerAToken}`)
      .send({
        policy_number: 'MOTOR-COMP-2026',
        vehicle_number: 'mh12ab1234',
        incident_summary: 'Front bumper scratch while parking in mall.',
      });
    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.vehicle_number, 'MH12AB1234');
    assert.equal(res.body.data.status, 'SUBMITTED');
  });

  it('Invalid workflow transition returns 400', async () => {
    const res = await request(app)
      .patch(`/api/v1/claims/${IDS.claimA}`)
      .set('Authorization', `Bearer ${agentAToken}`)
      .send({ status: 'UNDER_REVIEW' });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'INVALID_TRANSITION');
  });

  it('Unauthorized internal API call returns 401', async () => {
    const res = await request(app)
      .post('/api/v1/internal/document-checks')
      .send({
        document_id: IDS.docB,
        check_type: 'ocr',
        status: 'PASSED',
      });
    assert.equal(res.status, 401);
  });

  it('Authorized internal API call records audit entry', async () => {
    const res = await request(app)
      .post('/api/v1/internal/document-checks')
      .set('x-internal-api-key', process.env.INTERNAL_API_KEY)
      .send({
        document_id: IDS.docB,
        check_type: 'ocr',
        status: 'PASSED',
        confidence: 0.94,
      });
    assert.equal(res.status, 201);
    assert.equal(auditEntries.length, 1);
    assert.equal(auditEntries[0].action, 'DOCUMENT_CHECK_RECORDED');
    assert.ok(auditEntries[0].record_hash);
  });

  it('AI service unavailable returns graceful stub response in chat', async () => {
    const res = await request(app)
      .post(`/api/v1/chat/sessions/${IDS.sessionA}/messages`)
      .set('Authorization', `Bearer ${customerAToken}`)
      .send({ message_text: 'Mera claim kaha tak pahucha?', language: 'hi' });
    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.match(res.body.data.assistant_message.message_text, /SUBMITTED/);
  });

  it('Unauthorized document URL access returns 403', async () => {
    const res = await request(app)
      .get(`/api/v1/documents/${IDS.docB}/url`)
      .set('Authorization', `Bearer ${customerAToken}`);
    assert.equal(res.status, 403);
  });

  it('Voice transcribe returns graceful fallback when SARVAM_API_KEY is unset', async () => {
    const res = await request(app)
      .post('/api/v1/voice/transcribe')
      .set('Authorization', `Bearer ${customerAToken}`)
      .attach('audio', Buffer.from('fake wav bytes'), { filename: 'sample.wav', contentType: 'audio/wav' });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.fallback, true);
  });

  it('Admin can access audit verification endpoint', async () => {
    const res = await request(app)
      .get('/api/v1/audit/verify')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
  });

  it('Customer cannot access admin audit endpoint (403)', async () => {
    const res = await request(app)
      .get('/api/v1/audit')
      .set('Authorization', `Bearer ${customerAToken}`);
    assert.equal(res.status, 403);
  });

  it('Duplicate document upload with matching SHA-256 returns 409', async () => {
    const res = await request(app)
      .post(`/api/v1/claims/${IDS.claimA}/documents`)
      .set('Authorization', `Bearer ${customerAToken}`)
      .field('doc_type', 'damage_photo')
      .attach('file', Buffer.from('fake image bytes'), { filename: 'car.jpg', contentType: 'image/jpeg' });
    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, 'DUPLICATE_DOCUMENT');
  });

  it('Vision verification falls back safely to HUMAN_REVIEW when AI engine is offline', async () => {
    const result = await aiClient.verifyVehiclePhoto({
      buffer: Buffer.from('fake image bytes'),
      mimeType: 'image/jpeg',
      expectedVehicleNumber: 'MH12AB1234',
    });
    assert.equal(result.decision, 'HUMAN_REVIEW');
    assert.equal(result.stub, true);
  });
});

// Restore references cleanly on process exit
process.on('exit', () => {
  db.query = originalQuery;
  db.withTransaction = originalWithTransaction;
  void aiClient;
});
