const fs = require('node:fs');
const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });
const { Client } = require('pg');

async function main() {
  const input = process.argv[2];
  if (!input) throw new Error('Specify the SQL file to run.');
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');

  const file = path.resolve(__dirname, '..', input);
  const sql = fs.readFileSync(file, 'utf8');
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 5000,
  });
  let connected = false;
  try {
    await client.connect();
    connected = true;
    await client.query(sql);
    console.log(`SQL script completed: ${path.relative(path.resolve(__dirname, '..'), file)}`);
  } finally {
    if (connected) await client.end();
  }
}

main().catch((error) => {
  const detail = error.message || error.code || error.name || 'Unknown error';
  const causes = Array.isArray(error.errors)
    ? error.errors.map((cause) => `${cause.code || cause.name}: ${cause.message}`).join('; ')
    : '';
  console.error('Could not run SQL script:', causes || detail);
  process.exitCode = 1;
});
