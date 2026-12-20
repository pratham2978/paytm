const fs = require('fs');
const path = require('path');
const db = require('../config/db');

async function main() {
  const sqlPath = path.resolve(__dirname, '../../../database/08_saathi_kamai_schema.sql');
  const sql = fs.readFileSync(sqlPath, 'utf8');
  await db.query(sql);
  console.log('Saathi Kamai schema applied successfully.');
  await db.closePool();
}

main().catch((err) => {
  console.error('Failed to apply Saathi Kamai schema:', err.message);
  process.exit(1);
});
