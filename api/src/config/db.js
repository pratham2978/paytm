const { Pool } = require('pg');
const env = require('./env');

let pool = null;

function getPool() {
  if (!pool) {
    if (!env.DATABASE_URL) {
      throw new Error('DATABASE_URL is not configured.');
    }
    pool = new Pool({
      connectionString: env.DATABASE_URL,
      ssl: env.DB_SSL ? { rejectUnauthorized: false } : false,
      min: env.DB_POOL_MIN,
      max: env.DB_POOL_MAX,
      connectionTimeoutMillis: env.DB_CONNECTION_TIMEOUT,
    });
    pool.on('error', (err) => {
      console.error('[db] Unexpected idle client error:', err.message);
    });
  }
  return pool;
}

async function query(text, params = []) {
  return getPool().query(text, params);
}

/**
 * Run a callback inside a PostgreSQL transaction with verified user context
 * set via SET LOCAL for Phase 1 RLS policies.
 */
async function withTransaction(fn, user = null) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    if (user && user.id && user.role) {
      await client.query("SELECT set_config('app.current_user_id', $1, true)", [String(user.id)]);
      await client.query("SELECT set_config('app.current_user_role', $1, true)", [
        String(user.role).toLowerCase(),
      ]);
    }
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

module.exports = {
  getPool,
  query,
  withTransaction,
  closePool,
};
