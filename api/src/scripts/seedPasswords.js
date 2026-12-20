/**
 * Sets bcrypt password hashes for the seeded Phase 1 demo accounts.
 * Requires DATABASE_URL and DEMO_USER_PASSWORD (or defaults to 'SaathiDemo@2026' for local dev).
 *
 * Usage:
 *   npm run seed:passwords
 */
const bcrypt = require('bcryptjs');
const db = require('../config/db');

async function main() {
  const password = process.env.DEMO_USER_PASSWORD || 'SaathiDemo@2026';
  const hash = await bcrypt.hash(password, 12);

  const emails = ['customer@saathi.demo', 'agent@saathi.demo', 'admin@saathi.demo'];
  const result = await db.query(
    `UPDATE public.app_users
        SET password_hash = $1
      WHERE email = ANY($2::text[])
      RETURNING email, role`,
    [hash, emails]
  );

  console.log(`Updated password hashes for ${result.rowCount} demo account(s):`);
  for (const row of result.rows) {
    console.log(`  - ${row.email} (${row.role})`);
  }
  await db.closePool();
}

main().catch((err) => {
  console.error('Failed to seed demo passwords:', err.message);
  process.exit(1);
});
