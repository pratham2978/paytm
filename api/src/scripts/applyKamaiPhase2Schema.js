const fs = require('fs');
const path = require('path');
const db = require('../config/db');

async function main() {
  const sqlPath = path.resolve(__dirname, '../../../database/09_kamai_phase2_schema.sql');
  const sql = fs.readFileSync(sqlPath, 'utf8');
  await db.query(sql);
  console.log('Saathi Kamai Phase 2 schema applied successfully.');
  await db.closePool();
}

main().catch((err) => {
  console.error('Failed to apply Saathi Kamai Phase 2 schema:', err.message);
  process.exit(1);
});
