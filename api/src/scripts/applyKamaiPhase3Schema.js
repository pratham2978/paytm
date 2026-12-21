const fs = require('fs');
const path = require('path');
const db = require('../config/db');

async function main() {
  const sqlPath = path.resolve(__dirname, '../../../database/10_kamai_phase3_schema.sql');
  const sql = fs.readFileSync(sqlPath, 'utf8');
  await db.query(sql);
  console.log('Saathi Kamai Phase 3 schema and demo partners applied successfully.');
  await db.closePool();
}

main().catch((err) => {
  console.error('Failed to apply Saathi Kamai Phase 3 schema:', err.message);
  process.exit(1);
});
