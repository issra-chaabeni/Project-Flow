const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });
const bcrypt = require('bcryptjs');
const { Client } = require('pg');

async function main() {
  const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  const fullName = process.env.BOOTSTRAP_ADMIN_NAME?.trim();
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  delete process.env.BOOTSTRAP_ADMIN_EMAIL;
  delete process.env.BOOTSTRAP_ADMIN_NAME;
  delete process.env.BOOTSTRAP_ADMIN_PASSWORD;

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254
    || !fullName || !password || password.length < 12 || Buffer.byteLength(password, 'utf8') > 72) {
    throw new Error('Provide a valid email, a name, and a password of 12 to 72 UTF-8 bytes.');
  }
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');

  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('plateforme-gestion-bootstrap-admin'))");
    const existing = await client.query("SELECT 1 FROM users WHERE role = 'admin' LIMIT 1");
    if (existing.rowCount) throw new Error('An administrator already exists; initial bootstrap is disabled.');

    const rounds = Math.min(14, Math.max(10, Number(process.env.BCRYPT_ROUNDS) || 12));
    const passwordHash = await bcrypt.hash(password, rounds);
    await client.query(
      "INSERT INTO users (email, password_hash, full_name, role) VALUES ($1, $2, $3, 'admin')",
      [email, passwordHash, fullName]
    );
    await client.query('COMMIT');
    console.log(`Initial administrator created: ${email}`);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error('Could not create the initial administrator:', error.message);
  process.exitCode = 1;
});
